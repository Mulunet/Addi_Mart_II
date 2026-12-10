import React from 'react';

export const ProductGridSkeleton: React.FC<{count?: number}> = ({count = 8}) => {
  return (
    <div
      className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-4"
      aria-busy="true"
      aria-label="Loading groceries"
    >
      {Array.from({length: count}).map((_, idx) => (
        <div
          key={idx}
          className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse flex flex-col"
        >
          <div className="aspect-[4/3] w-full bg-slate-200/80" />
          <div className="p-3 sm:p-4 space-y-2.5 flex-1 flex flex-col">
            <div className="h-3 w-3/4 rounded bg-slate-200/80" />
            <div className="h-4 w-5/6 rounded bg-slate-200" />
            <div className="flex gap-1.5 pt-1">
              <div className="h-6 w-12 rounded-md bg-slate-200/70" />
              <div className="h-6 w-12 rounded-md bg-slate-200/70" />
            </div>
            <div className="mt-auto pt-3 flex items-center justify-between gap-2">
              <div className="h-5 w-16 rounded bg-slate-200" />
              <div className="h-9 w-16 rounded-lg bg-slate-200/80" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
