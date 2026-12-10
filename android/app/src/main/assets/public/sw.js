/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "fd8c3225698a6b3a915f15b7619479f4"
  }, {
    "url": "pwa-512x512.png",
    "revision": "483947bd7dbd975b11a9641ed20ab605"
  }, {
    "url": "pwa-192x192.png",
    "revision": "b2c21cccff9def384157b4e078436d74"
  }, {
    "url": "index.html",
    "revision": "bfe16d58af9357b64df52b1c81c3123f"
  }, {
    "url": "icon.svg",
    "revision": "95c5540f7c40ed4457a52a12094416f5"
  }, {
    "url": "favicon.ico",
    "revision": "ce28cd1fc1f24166d41172ccc3ebf9ab"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "f66304684fdb63cb4fffd00004393873"
  }, {
    "url": "assets/rolldown-runtime-BLXQ4ufn.js",
    "revision": null
  }, {
    "url": "assets/react-vendor-Dqivv5PQ.js",
    "revision": null
  }, {
    "url": "assets/index-C9V7Ogen.js",
    "revision": null
  }, {
    "url": "assets/index-BtSPL3Z4.css",
    "revision": null
  }, {
    "url": "assets/icons-vendor-DfKyWe9-.js",
    "revision": null
  }, {
    "url": "assets/hero_mekelle_groceries-jkkl40X5.webp",
    "revision": null
  }, {
    "url": "assets/firebase-vendor-CRIlfBDS.js",
    "revision": null
  }, {
    "url": "assets/cat_oil_spices-DUCQNHHk.webp",
    "revision": null
  }, {
    "url": "assets/cat_grains_teff-DFduIkES.webp",
    "revision": null
  }, {
    "url": "assets/cat_fresh_produce-DjSRDJO3.webp",
    "revision": null
  }, {
    "url": "assets/cat_dairy_bakery-BAP53iuu.webp",
    "revision": null
  }, {
    "url": "assets/cat_beverages_coffee-VjjBQHbt.webp",
    "revision": null
  }, {
    "url": "assets/capacitor-vendor-C_pmlmtu.js",
    "revision": null
  }, {
    "url": "assets/StoreOpsSuite-D_OXLoK0.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "f66304684fdb63cb4fffd00004393873"
  }, {
    "url": "icon.svg",
    "revision": "95c5540f7c40ed4457a52a12094416f5"
  }, {
    "url": "pwa-192x192.png",
    "revision": "b2c21cccff9def384157b4e078436d74"
  }, {
    "url": "pwa-512x512.png",
    "revision": "483947bd7dbd975b11a9641ed20ab605"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "fd8c3225698a6b3a915f15b7619479f4"
  }, {
    "url": "manifest.webmanifest",
    "revision": "d3602caae1d9a84aa3c1b04a060c984f"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
