import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Database,
  Download,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../config/firebase';
import {useAuth} from '../context/AuthContext';
import {FALLBACK_PRODUCTS} from '../data/mekelle';
import {OrderStage, Product, StockStatus} from '../types';

interface FirestoreCatalogRow {
  id: string;
  nameEn: string;
  nameTi: string;
  category: Product['category'];
  unit: Product['unit'];
  unitAmount: string;
  priceEtb: number;
  compareAtEtb?: number;
  stockStatus: StockStatus;
  stockCount: number;
}

interface FirestoreInventoryMeta {
  productId: string;
  costEtb: number;
  reorderLevel: number;
}

interface FirestoreOrderRow {
  orderId: string;
  customerUid: string;
  channel: string;
  customerName: string;
  phone: string;
  subCityNameEn: string;
  landmark: string;
  deliverySlot: string;
  riderNote: string;
  items: Array<{
    sku: string;
    nameEn: string;
    qty: number;
    priceEtb: number;
    lineTotalEtb: number;
  }>;
  paymentMethod: string;
  paymentRef: string;
  promoCode: string;
  subtotalEtb: number;
  discountEtb: number;
  deliveryFeeEtb: number;
  totalEtb: number;
  deliveryPin: string;
  stage: OrderStage;
  createdAt?: Timestamp;
}

interface FirestoreExpenseRow {
  id: string;
  title: string;
  category: 'fuel' | 'restock' | 'packaging' | 'rent' | 'rider' | 'other';
  amountEtb: number;
  note: string;
  createdAt?: Timestamp;
}

type OpsTab = 'overview' | 'stock' | 'orders' | 'expenses';

const STAGE_NAMES: Record<OrderStage, string> = {
  0: 'Order Received',
  1: 'Packing at Store',
  2: 'Bajaj Dispatched',
  3: 'Delivered',
};

function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

function defaultCostForPrice(priceEtb: number): number {
  return Math.max(1, Math.round(priceEtb * 0.82));
}

export const StoreOpsSuite: React.FC<{onRefreshCatalog: () => void}> = ({onRefreshCatalog}) => {
  const {user, authReady, isAdmin} = useAuth();

  const [activeTab, setActiveTab] = useState<OpsTab>('overview');
  const [catalogDocs, setCatalogDocs] = useState<FirestoreCatalogRow[]>([]);
  const [metaMap, setMetaMap] = useState<Record<string, FirestoreInventoryMeta>>({});
  const [orderRows, setOrderRows] = useState<FirestoreOrderRow[]>([]);
  const [expenseRows, setExpenseRows] = useState<FirestoreExpenseRow[]>([]);

  const [stockSearch, setStockSearch] = useState('');
  const [isSyncingSeed, setIsSyncingSeed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [opsMessage, setOpsMessage] = useState<string | null>(null);

  // New Expense Form State
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] =
    useState<FirestoreExpenseRow['category']>('fuel');
  const [expAmount, setExpAmount] = useState('');
  const [expNote, setExpNote] = useState('');

  useEffect(() => {
    if (!authReady || !user || !isAdmin) return;

    const unsubCatalog = onSnapshot(
      query(collection(db, 'catalog'), limit(100)),
      (snap) => {
        const rows: FirestoreCatalogRow[] = snap.docs.map(
          (d) => d.data() as FirestoreCatalogRow,
        );
        setCatalogDocs(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'catalog'),
    );

    const unsubMeta = onSnapshot(
      query(collection(db, 'inventory_meta'), limit(100)),
      (snap) => {
        const next: Record<string, FirestoreInventoryMeta> = {};
        for (const d of snap.docs) {
          const data = d.data() as FirestoreInventoryMeta;
          next[d.id] = data;
        }
        setMetaMap(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'inventory_meta'),
    );

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setOrderRows(snap.docs.map((d) => d.data() as FirestoreOrderRow));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders'),
    );

    const unsubExpenses = onSnapshot(
      query(collection(db, 'expenses'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setExpenseRows(snap.docs.map((d) => d.data() as FirestoreExpenseRow));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'expenses'),
    );

    return () => {
      unsubCatalog();
      unsubMeta();
      unsubOrders();
      unsubExpenses();
    };
  }, [authReady, user, isAdmin, refreshTick]);

  // Merge Firestore catalog rows with static 25-SKU fallback for display completeness
  const mergedStock = useMemo(() => {
    const remoteMap = new Map(catalogDocs.map((row) => [row.id, row]));
    return FALLBACK_PRODUCTS.map((base) => {
      const live = remoteMap.get(base.id);
      const meta = metaMap[base.id];
      const priceEtb = live?.priceEtb ?? base.priceEtb;
      const stockCount = live?.stockCount ?? base.stockCount;
      const stockStatus = live?.stockStatus ?? base.stockStatus;
      const costEtb = meta?.costEtb ?? defaultCostForPrice(priceEtb);
      const reorderLevel = meta?.reorderLevel ?? 6;
      return {
        id: base.id,
        nameEn: live?.nameEn ?? base.nameEn,
        nameTi: live?.nameTi ?? base.nameTi,
        category: live?.category ?? base.category,
        unit: live?.unit ?? base.unit,
        unitAmount: live?.unitAmount ?? base.unitAmount,
        priceEtb,
        compareAtEtb: live?.compareAtEtb ?? base.compareAtEtb,
        stockStatus,
        stockCount,
        costEtb,
        reorderLevel,
        inFirestore: Boolean(live),
      };
    });
  }, [catalogDocs, metaMap]);

  const kpis = useMemo(() => {
    const stockValueEtb = mergedStock.reduce(
      (sum, item) => sum + item.stockCount * item.priceEtb,
      0,
    );
    const reorderAlerts = mergedStock.filter(
      (item) => item.stockCount <= item.reorderLevel || item.stockStatus !== 'in_stock',
    );
    const ticketRevenueEtb = orderRows.reduce((sum, o) => sum + (o.totalEtb || 0), 0);
    const opExpensesEtb = expenseRows.reduce((sum, e) => sum + (e.amountEtb || 0), 0);
    const restockExpensesEtb = expenseRows
      .filter((e) => e.category === 'restock')
      .reduce((sum, e) => sum + (e.amountEtb || 0), 0);

    // Estimated gross margin from sold items using inventory_meta cost or 18% baseline
    const metaCostLookup = new Map(mergedStock.map((m) => [m.id, m.costEtb]));
    let estCogs = 0;
    for (const order of orderRows) {
      for (const item of order.items || []) {
        const unitCost = metaCostLookup.get(item.sku) ?? defaultCostForPrice(item.priceEtb);
        estCogs += unitCost * item.qty;
      }
    }
    const estMarginEtb = Math.max(0, ticketRevenueEtb - estCogs);

    return {
      stockValueEtb,
      reorderAlerts,
      ticketRevenueEtb,
      opExpensesEtb,
      restockExpensesEtb,
      estMarginEtb,
    };
  }, [mergedStock, orderRows, expenseRows]);

  const filteredStock = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    if (!q) return mergedStock;
    return mergedStock.filter(
      (item) =>
        item.id.toLowerCase().includes(q) ||
        item.nameEn.toLowerCase().includes(q) ||
        item.nameTi.toLowerCase().includes(q),
    );
  }, [mergedStock, stockSearch]);

  if (!authReady || !user || !isAdmin) {
    return null;
  }

  const showToast = (msg: string) => {
    setOpsMessage(msg);
    window.setTimeout(() => setOpsMessage(null), 2800);
  };

  const handleSeed25Skus = async () => {
    setIsSyncingSeed(true);
    try {
      const batch = writeBatch(db);
      for (const item of FALLBACK_PRODUCTS) {
        const catalogRef = doc(db, 'catalog', item.id);
        const metaRef = doc(db, 'inventory_meta', item.id);
        const catPayload: Record<string, unknown> = {
          id: item.id,
          nameEn: item.nameEn.slice(0, 120),
          nameTi: item.nameTi.slice(0, 120),
          category: item.category,
          unit: item.unit,
          unitAmount: item.unitAmount.slice(0, 16),
          priceEtb: item.priceEtb,
          stockStatus: item.stockStatus,
          stockCount: item.stockCount,
          updatedAt: serverTimestamp(),
          updatedByUid: user.uid,
        };
        if (typeof item.compareAtEtb === 'number') {
          catPayload.compareAtEtb = item.compareAtEtb;
        }
        batch.set(catalogRef, catPayload, {merge: false});
        batch.set(
          metaRef,
          {
            productId: item.id,
            costEtb: defaultCostForPrice(item.priceEtb),
            reorderLevel: 6,
            updatedAt: serverTimestamp(),
            updatedByUid: user.uid,
          },
          {merge: false},
        );
      }
      await batch.commit();
      onRefreshCatalog();
      showToast('25 Launch SKUs synchronized to Firestore.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'catalog');
    } finally {
      setIsSyncingSeed(false);
    }
  };

  const handleUpdateSku = async (
    sku: typeof mergedStock[number],
    patch: {priceEtb?: number; stockCount?: number; costEtb?: number; reorderLevel?: number},
  ) => {
    setBusyId(sku.id);
    const nextPrice = Math.max(1, Math.round(patch.priceEtb ?? sku.priceEtb));
    const nextCount = Math.max(0, Math.round(patch.stockCount ?? sku.stockCount));
    const nextReorder = Math.max(0, Math.round(patch.reorderLevel ?? sku.reorderLevel));
    const nextCost = Math.max(0, Math.round(patch.costEtb ?? sku.costEtb));
    const nextStatus: StockStatus =
      nextCount <= 0 ? 'out_of_stock' : nextCount <= nextReorder ? 'low_stock' : 'in_stock';

    try {
      const catRef = doc(db, 'catalog', sku.id);
      if (sku.inFirestore) {
        await updateDoc(catRef, {
          priceEtb: nextPrice,
          stockCount: nextCount,
          stockStatus: nextStatus,
          updatedAt: serverTimestamp(),
          updatedByUid: user.uid,
        });
      } else {
        const payload: Record<string, unknown> = {
          id: sku.id,
          nameEn: sku.nameEn.slice(0, 120),
          nameTi: sku.nameTi.slice(0, 120),
          category: sku.category,
          unit: sku.unit,
          unitAmount: sku.unitAmount.slice(0, 16),
          priceEtb: nextPrice,
          stockStatus: nextStatus,
          stockCount: nextCount,
          updatedAt: serverTimestamp(),
          updatedByUid: user.uid,
        };
        if (typeof sku.compareAtEtb === 'number') {
          payload.compareAtEtb = sku.compareAtEtb;
        }
        await setDoc(catRef, payload);
      }

      const metaRef = doc(db, 'inventory_meta', sku.id);
      if (metaMap[sku.id]) {
        await updateDoc(metaRef, {
          costEtb: nextCost,
          reorderLevel: nextReorder,
          updatedAt: serverTimestamp(),
          updatedByUid: user.uid,
        });
      } else {
        await setDoc(metaRef, {
          productId: sku.id,
          costEtb: nextCost,
          reorderLevel: nextReorder,
          updatedAt: serverTimestamp(),
          updatedByUid: user.uid,
        });
      }

      onRefreshCatalog();
      showToast(`Updated ${sku.id}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `catalog/${sku.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvanceOrder = async (order: FirestoreOrderRow, nextStage: OrderStage) => {
    setBusyId(order.orderId);
    try {
      await updateDoc(doc(db, 'orders', order.orderId), {
        stage: nextStage,
        updatedAt: serverTimestamp(),
      });
      showToast(`${order.orderId} → ${STAGE_NAMES[nextStage]}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.orderId}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = expTitle.trim().slice(0, 100);
    const amountEtb = Math.round(Number(expAmount));
    const note = expNote.trim().slice(0, 200);
    if (!title || !Number.isFinite(amountEtb) || amountEtb <= 0) return;

    const id = `EXP-${Date.now().toString(36).toUpperCase()}`;
    setBusyId(id);
    try {
      await setDoc(doc(db, 'expenses', id), {
        id,
        title,
        category: expCategory,
        amountEtb,
        note,
        recordedByUid: user.uid,
        createdAt: serverTimestamp(),
      });
      setExpTitle('');
      setExpAmount('');
      setExpNote('');
      showToast(`Recorded ${title}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `expenses/${id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteExpense = async (expenseId: string) => {
    setBusyId(expenseId);
    try {
      await deleteDoc(doc(db, 'expenses', expenseId));
      showToast('Expense removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `expenses/${expenseId}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    const lines: string[] = [];
    lines.push(
      ['Section', 'ID', 'Label', 'Category', 'Qty/Stage', 'Amount (ETB)', 'Meta'].map(sanitizeCsvCell).join(','),
    );
    for (const s of mergedStock) {
      lines.push(
        ['STOCK', s.id, s.nameEn, s.category, s.stockCount, s.priceEtb, `Cost:${s.costEtb} Reorder:${s.reorderLevel}`]
          .map(sanitizeCsvCell)
          .join(','),
      );
    }
    for (const o of orderRows) {
      lines.push(
        ['ORDER', o.orderId, o.customerName, o.subCityNameEn, STAGE_NAMES[o.stage], o.totalEtb, `${o.paymentMethod} PIN:${o.deliveryPin}`]
          .map(sanitizeCsvCell)
          .join(','),
      );
    }
    for (const ex of expenseRows) {
      lines.push(
        ['EXPENSE', ex.id, ex.title, ex.category, 1, ex.amountEtb, ex.note]
          .map(sanitizeCsvCell)
          .join(','),
      );
    }

    const blob = new Blob([lines.join('\n')], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `addimart-store-ops-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const chartSeries = [
    {label: 'Revenue', value: kpis.ticketRevenueEtb, color: 'bg-emerald-800'},
    {label: 'Est. Margin', value: kpis.estMarginEtb, color: 'bg-emerald-500'},
    {label: 'Restocks', value: kpis.restockExpensesEtb, color: 'bg-amber-500'},
    {label: 'Op. Expenses', value: kpis.opExpensesEtb, color: 'bg-rose-500'},
  ];
  const chartMax = Math.max(100, ...chartSeries.map((c) => c.value));

  return (
    <main className="max-w-7xl mx-auto w-full px-3 sm:px-6 py-5 pb-28 space-y-5">
      {opsMessage && (
        <div
          role="status"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-40 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white shadow-md"
        >
          {opsMessage}
        </div>
      )}

      {/* Store Ops Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-emerald-700 shrink-0" />
            <span>Addi Mart — Store Operations Suite</span>
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600">
            Manager Mode · Live Firestore Sync ({catalogDocs.length}/25 SKUs synced)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {catalogDocs.length < FALLBACK_PRODUCTS.length && (
            <button
              type="button"
              disabled={isSyncingSeed}
              onClick={() => void handleSeed25Skus()}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{isSyncingSeed ? 'Syncing SKUs...' : 'Sync 25 Launch SKUs'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setRefreshTick((t) => t + 1);
              onRefreshCatalog();
            }}
            className="min-w-[38px] min-h-[38px] px-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 flex items-center justify-center cursor-pointer"
            aria-label="Refresh Store Ops"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards (2x2 on mobile, 4-col on desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs font-medium text-slate-500">Stock Value</p>
          <p className="mt-1 text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.stockValueEtb.toLocaleString()} ETB
          </p>
        </div>
        <div className="bg-white border border-amber-300 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs font-medium text-slate-500">Reorder Alerts</p>
          <p className="mt-1 text-lg sm:text-2xl font-bold text-amber-600 tabular-nums">
            {kpis.reorderAlerts.length} SKUs
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs font-medium text-slate-500">Ticket Revenue</p>
          <p className="mt-1 text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.ticketRevenueEtb.toLocaleString()} ETB
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs font-medium text-slate-500">Op. Expenses</p>
          <p className="mt-1 text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.opExpensesEtb.toLocaleString()} ETB
          </p>
        </div>
      </div>

      {/* Ops Navigation Tabs */}
      <div className="border-b border-slate-200 flex items-center gap-4 sm:gap-6 overflow-x-auto no-scrollbar">
        {(
          [
            {id: 'overview', label: 'Overview'},
            {id: 'stock', label: `Stock (${mergedStock.length})`},
            {id: 'orders', label: `Orders (${orderRows.length})`},
            {id: 'expenses', label: `Expenses (${expenseRows.length})`},
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`pb-2.5 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Financial Overview Chart */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Financial Overview (ETB)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live comparison of ticket revenue, estimated margin, restocks &amp; operational expenses
              </p>
            </div>

            <div className="h-52 pt-4 flex items-end justify-around gap-3 border-b border-slate-200 px-2">
              {chartSeries.map((bar) => {
                const heightPct = Math.max(4, Math.round((bar.value / chartMax) * 100));
                return (
                  <div key={bar.label} className="flex-1 flex flex-col items-center h-full justify-end">
                    <span className="text-[11px] font-semibold text-slate-700 tabular-nums mb-1.5">
                      {bar.value.toLocaleString()}
                    </span>
                    <div className="w-full max-w-[56px] flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-lg transition-all duration-300 ${bar.color}`}
                        style={{height: `${heightPct}%`}}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-around text-xs font-medium text-slate-600 px-2">
              {chartSeries.map((bar) => (
                <span key={bar.label} className="text-center truncate">
                  {bar.label}
                </span>
              ))}
            </div>
          </div>

          {/* Reorder Alerts Card */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Low Stock &amp; Reorder Watch</span>
              </h2>
              <span className="text-xs font-semibold text-amber-700 tabular-nums">
                {kpis.reorderAlerts.length} alerts
              </span>
            </div>

            {kpis.reorderAlerts.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                All SKUs are above reorder threshold.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {kpis.reorderAlerts.map((sku) => (
                  <div key={sku.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {sku.nameEn}
                      </p>
                      <p className="text-[11px] text-amber-700 tabular-nums">
                        {sku.id} · Left: {sku.stockCount} (Min {sku.reorderLevel})
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === sku.id}
                      onClick={() => void handleUpdateSku(sku, {stockCount: sku.stockCount + 10})}
                      className="min-h-[32px] px-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold hover:bg-emerald-600 hover:text-white shrink-0 cursor-pointer"
                    >
                      +10 Stock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'stock' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={stockSearch}
                onChange={(e) => setStockSearch(e.target.value)}
                placeholder="Filter by SKU or product name..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {filteredStock.map((sku) => (
              <StockEditorRow
                key={sku.id}
                sku={sku}
                busy={busyId === sku.id}
                onSave={(patch) => void handleUpdateSku(sku, patch)}
              />
            ))}
          </div>
        </div>
      )}

      {activeTab === 'orders' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
          {orderRows.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <ShoppingBag className="w-8 h-8 mx-auto text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-800">
                No Firestore orders synced yet
              </p>
              <p className="mt-1 text-xs">
                Orders placed by signed-in shoppers or managers appear live here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {orderRows.map((order) => (
                <div key={order.orderId} className="py-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900 tabular-nums">
                        {order.orderId} · {order.totalEtb.toLocaleString()} ETB · PIN{' '}
                        {order.deliveryPin}
                      </p>
                      <p className="text-xs text-slate-600">
                        {order.customerName} ({order.phone}) · {order.subCityNameEn} —{' '}
                        {order.landmark}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {order.paymentMethod.toUpperCase()}
                        {order.paymentRef ? ` (${order.paymentRef})` : ''} · {order.channel}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                      {STAGE_NAMES[order.stage]}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {([0, 1, 2, 3] as OrderStage[]).map((stageVal) => (
                      <button
                        key={stageVal}
                        type="button"
                        disabled={busyId === order.orderId || order.stage === stageVal}
                        onClick={() => void handleAdvanceOrder(order, stageVal)}
                        className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                          order.stage === stageVal
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {STAGE_NAMES[stageVal]}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form
            onSubmit={(e) => void handleAddExpense(e)}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 h-fit"
          >
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-emerald-700" />
              <span>Log Operational Expense</span>
            </h2>
            <input
              type="text"
              required
              maxLength={100}
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="Expense title (e.g. Bajaj fuel Hawelti)"
              className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={expCategory}
                onChange={(e) =>
                  setExpCategory(e.target.value as FirestoreExpenseRow['category'])
                }
                className="min-h-[40px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
              >
                <option value="fuel">Bajaj Fuel</option>
                <option value="restock">Stock Restock</option>
                <option value="packaging">Packaging</option>
                <option value="rider">Rider Payout</option>
                <option value="rent">Store Rent</option>
                <option value="other">Other</option>
              </select>
              <input
                type="number"
                required
                min={1}
                max={10000000}
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="Amount (ETB)"
                className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs tabular-nums"
              />
            </div>
            <input
              type="text"
              maxLength={200}
              value={expNote}
              onChange={(e) => setExpNote(e.target.value)}
              placeholder="Optional note / receipt ref"
              className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs"
            />
            <button
              type="submit"
              className="w-full min-h-[42px] rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Save Expense</span>
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
            <h2 className="text-sm font-bold text-slate-900 mb-3">Expense Ledger</h2>
            {expenseRows.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                No expenses logged yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {expenseRows.map((ex) => (
                  <div key={ex.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {ex.title}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {ex.category}
                        {ex.note ? ` · ${ex.note}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-bold text-slate-900 tabular-nums">
                        {ex.amountEtb.toLocaleString()} ETB
                      </span>
                      <button
                        type="button"
                        disabled={busyId === ex.id}
                        onClick={() => void handleDeleteExpense(ex.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label="Delete expense"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
};

const StockEditorRow: React.FC<{
  sku: {
    id: string;
    nameEn: string;
    unitAmount: string;
    unit: string;
    priceEtb: number;
    costEtb: number;
    stockCount: number;
    reorderLevel: number;
  };
  busy: boolean;
  onSave: (patch: {
    priceEtb?: number;
    costEtb?: number;
    stockCount?: number;
    reorderLevel?: number;
  }) => void;
}> = ({sku, busy, onSave}) => {
  const [price, setPrice] = useState(String(sku.priceEtb));
  const [cost, setCost] = useState(String(sku.costEtb));
  const [stock, setStock] = useState(String(sku.stockCount));

  useEffect(() => {
    setPrice(String(sku.priceEtb));
    setCost(String(sku.costEtb));
    setStock(String(sku.stockCount));
  }, [sku.priceEtb, sku.costEtb, sku.stockCount]);

  return (
    <div className="py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-[180px] flex-1">
        <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
          <Package className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          <span>{sku.nameEn}</span>
        </p>
        <p className="text-[11px] text-slate-500 tabular-nums">
          {sku.id} · {sku.unitAmount} {sku.unit}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <label className="flex items-center gap-1 text-slate-600">
          <span>Price</span>
          <input
            type="number"
            min={1}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-16 min-h-[34px] px-2 rounded-lg border border-slate-300 tabular-nums"
          />
        </label>
        <label className="flex items-center gap-1 text-slate-600">
          <span>Cost</span>
          <input
            type="number"
            min={0}
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            className="w-16 min-h-[34px] px-2 rounded-lg border border-slate-300 tabular-nums"
          />
        </label>
        <label className="flex items-center gap-1 text-slate-600">
          <span>Qty</span>
          <input
            type="number"
            min={0}
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            className="w-14 min-h-[34px] px-2 rounded-lg border border-slate-300 tabular-nums"
          />
        </label>

        <button
          type="button"
          disabled={busy}
          onClick={() =>
            onSave({
              priceEtb: Number(price) || sku.priceEtb,
              costEtb: Number(cost) || 0,
              stockCount: Number(stock) || 0,
            })
          }
          className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Save</span>
        </button>
      </div>
    </div>
  );
};

export default StoreOpsSuite;
