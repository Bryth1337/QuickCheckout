(function () {
  function svgDataUrl(svgMarkup) {
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svgMarkup)}`;
  }

  const IMG_SWEATER = svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" width="240" height="264" viewBox="0 0 240 264">
      <rect width="240" height="264" fill="#f4f4f7"/>
      <path d="M88 54 L152 54 L196 92 L174 122 L154 104 L154 214 L86 214 L86 104 L66 122 L44 92 Z" fill="#f4b41a"/>
      <path d="M104 54 Q120 68 136 54" fill="none" stroke="#d99b0a" stroke-width="4"/>
    </svg>
  `);

  const IMG_PACK = svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" width="240" height="264" viewBox="0 0 240 264">
      <rect width="240" height="264" fill="#f4f4f7"/>
      <rect x="74" y="62" width="92" height="142" rx="22" fill="#4b5563"/>
      <path d="M98 62 Q120 38 142 62" fill="none" stroke="#374151" stroke-width="8"/>
      <rect x="86" y="122" width="68" height="66" rx="12" fill="#374151"/>
      <rect x="112" y="114" width="16" height="14" rx="3" fill="#1f2937"/>
    </svg>
  `);

  const IMG_BOWLS = svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" width="240" height="264" viewBox="0 0 240 264">
      <rect width="240" height="264" fill="#f4f4f7"/>
      <path d="M74 110 H166 C164 142 145 156 120 156 C95 156 76 142 74 110 Z" fill="#ffffff" stroke="#d4d4d8" stroke-width="3"/>
      <path d="M68 156 H172 C170 192 149 208 120 208 C91 208 70 192 68 156 Z" fill="#d6c7b8"/>
    </svg>
  `);

  const IMG_CAP = svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" width="240" height="264" viewBox="0 0 240 264">
      <rect width="240" height="264" fill="#f4f4f7"/>
      <path d="M72 138 C72 96 168 96 168 138 Z" fill="#18181b"/>
      <path d="M64 138 Q120 152 186 142 L176 152 Q120 160 64 138 Z" fill="#27272a"/>
    </svg>
  `);

  const DEMO_PRODUCTS = [
    {
      id: "tee-sienna",
      name: "Basic Tee",
      variants: ["Sienna", "Large"],
      price: 32.0,
      quantity: 1,
      image: IMG_SWEATER,
      stockStatus: "In stock",
      inStock: true
    },
    {
      id: "pack-black",
      name: "Commuter Pack",
      variants: ["Black", "Medium"],
      price: 32.0,
      quantity: 1,
      image: IMG_PACK,
      stockStatus: "Ships in 3-4 weeks",
      inStock: false
    },
    {
      id: "bowls-sienna",
      name: "Ceramic Bowl Set",
      variants: ["Sienna", "Large"],
      price: 32.0,
      quantity: 1,
      image: IMG_BOWLS,
      stockStatus: "In stock",
      inStock: true
    },
    {
      id: "cap-obsidian",
      name: "Studio Cap",
      variants: ["Obsidian", "One Size"],
      price: 24.0,
      quantity: 1,
      image: IMG_CAP,
      stockStatus: "In stock",
      inStock: true
    }
  ];

  const checkout = new QuickCheckout({
    taxRate: 0.19,
    shippingCost: 5.0,
    checkoutDelayMs: 520,
    currency: "USD",
    locale: "en-US",
    onCheckout: async (orderPayload) => {
      console.info("[QuickCheckout Demo] Order payload ready:", orderPayload);
    }
  });

  function seedDefaultCart() {
    checkout.clearCart();
    checkout.addProduct({ ...DEMO_PRODUCTS[0], quantity: 1 });
    checkout.addProduct({ ...DEMO_PRODUCTS[1], quantity: 1 });
    checkout.addProduct({ ...DEMO_PRODUCTS[2], quantity: 1 });
  }

  function renderCatalogRow() {
    const grid = document.getElementById("catalog-grid");
    if (!grid) return;
    grid.textContent = "";

    for (const product of DEMO_PRODUCTS) {
      const item = document.createElement("div");
      item.className = "catalog-item";

      const info = document.createElement("div");
      info.style.minWidth = "0";

      const title = document.createElement("div");
      title.className = "catalog-item-title";
      title.textContent = product.name;

      const sub = document.createElement("div");
      sub.className = "catalog-item-sub";
      sub.textContent = `${product.variants[0]} · ${checkout.formatMoney(product.price)}`;

      info.append(title, sub);

      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "btn-add";
      addBtn.textContent = "Add";
      addBtn.addEventListener("click", () => {
        checkout.addProduct({ ...product, quantity: 1 });
      });

      item.append(info, addBtn);
      grid.appendChild(item);
    }
  }

  function bindControls() {
    const resetBtn = document.getElementById("btn-reset-demo");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => seedDefaultCart());
    }

    document.querySelectorAll(".promo-tag[data-code]").forEach((tag) => {
      tag.addEventListener("click", () => {
        const code = tag.getAttribute("data-code");
        if (!checkout.isEmpty() && !checkout.isProcessing && code) {
          checkout.applyDiscount(code);
        }
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    renderCatalogRow();
    bindControls();
    checkout.render("#checkout-container");
    seedDefaultCart();
  });
})();
