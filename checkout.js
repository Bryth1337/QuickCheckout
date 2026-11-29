/**
 * QuickCheckout — Reusable Vanilla JS Checkout System
 * Zero external dependencies. Safe DOM rendering without innerHTML for user input.
 */
class QuickCheckout {
  static DEFAULT_DISCOUNTS = {
    WELCOME10: { type: "percent", value: 10, label: "10% off" },
    SAVE20: { type: "percent", value: 20, label: "20% off" },
    FIXED5: { type: "fixed", value: 5, label: "$5.00 off" }
  };

  /**
   * @param {Object} [options]
   * @param {number} [options.taxRate=0.19] Tax rate as decimal (0.19 = 19%) or percentage (19 = 19%)
   * @param {number} [options.shippingCost=0] Flat shipping fee in currency units
   * @param {number} [options.checkoutDelayMs=520] Smooth transition duration before showing order modal
   * @param {string} [options.currency="USD"] ISO currency code (e.g., "USD", "EUR")
   * @param {string} [options.locale="en-US"] Locale for currency formatting
   * @param {Object} [options.discounts] Custom discount code map
   * @param {Function|null} [options.onCheckout] Hook for payment integration: (orderPayload) => Promise|Object
   * @param {Function|null} [options.onChange] State change callback: (state) => void
   */
  constructor(options = {}) {
    const safeOptions = options && typeof options === "object" ? options : {};

    this.taxRate = this._normalizeTaxRate(safeOptions.taxRate ?? 0.19);
    const rawShipping = Number(safeOptions.shippingCost ?? 0);
    this.shippingCost = Number.isFinite(rawShipping) && rawShipping >= 0 ? this._roundMoney(rawShipping) : 0;

    const rawDelay = Number(safeOptions.checkoutDelayMs ?? 520);
    this.checkoutDelayMs = Number.isFinite(rawDelay) && rawDelay >= 0 ? Math.min(3000, rawDelay) : 520;

    this.currency = typeof safeOptions.currency === "string" && safeOptions.currency.trim()
      ? safeOptions.currency.trim().toUpperCase()
      : "USD";
    this.locale = typeof safeOptions.locale === "string" && safeOptions.locale.trim()
      ? safeOptions.locale.trim()
      : "en-US";

    this.discounts = {
      ...QuickCheckout.DEFAULT_DISCOUNTS,
      ...(safeOptions.discounts && typeof safeOptions.discounts === "object" ? safeOptions.discounts : {})
    };

    this.onCheckout = typeof safeOptions.onCheckout === "function" ? safeOptions.onCheckout : null;
    this.onChange = typeof safeOptions.onChange === "function" ? safeOptions.onChange : null;

    this.items = new Map();
    this.appliedDiscount = null;
    this.discountMessage = null;
    this.container = null;
    this.lastOrder = null;
    this.isProcessing = false;
  }

  _normalizeTaxRate(rawRate) {
    const num = Number(rawRate);
    if (!Number.isFinite(num) || num < 0) {
      return 0.19;
    }
    return num > 1 ? num / 100 : num;
  }

  _roundMoney(amount) {
    const num = Number(amount);
    if (!Number.isFinite(num)) return 0;
    return Math.round((num + Number.EPSILON) * 100) / 100;
  }

  _validateProductInput(product, requirePrice = true) {
    if (!product || typeof product !== "object") {
      throw new Error("Invalid product object.");
    }
    const id = String(product.id ?? "").trim();
    if (!id) {
      throw new Error("Product requires a valid ID.");
    }
    const name = String(product.name ?? "").trim();
    if (!name) {
      throw new Error("Product requires a name.");
    }
    let price = 0;
    if (requirePrice || product.price !== undefined) {
      price = Number(product.price);
      if (!Number.isFinite(price) || price < 0) {
        throw new Error("Product price must be a non-negative number.");
      }
    }
    const quantity = product.quantity === undefined ? 1 : Number(product.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new Error("Product quantity must be an integer greater than or equal to 1.");
    }

    const variants = Array.isArray(product.variants)
      ? product.variants.map((v) => String(v)).filter(Boolean)
      : product.variant
        ? [String(product.variant)]
        : [];

    const image = typeof product.image === "string" && product.image.trim() ? product.image.trim() : "";
    const stockStatus = typeof product.stockStatus === "string" && product.stockStatus.trim()
      ? product.stockStatus.trim()
      : "In stock";
    const inStock = product.inStock !== false;

    return {
      id,
      name,
      price: this._roundMoney(price),
      quantity,
      variants,
      image,
      stockStatus,
      inStock
    };
  }

  formatMoney(amount) {
    const rounded = this._roundMoney(amount);
    try {
      return new Intl.NumberFormat(this.locale, {
        style: "currency",
        currency: this.currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(rounded);
    } catch (_) {
      return `${rounded.toFixed(2)} ${this.currency}`;
    }
  }

  setTaxRate(rate) {
    this.taxRate = this._normalizeTaxRate(rate);
    this._notifyAndRender();
    return this.getTotals();
  }

  setShippingCost(cost) {
    const num = Number(cost);
    this.shippingCost = Number.isFinite(num) && num >= 0 ? this._roundMoney(num) : 0;
    this._notifyAndRender();
    return this.getTotals();
  }

  isEmpty() {
    return this.items.size === 0;
  }

  getItems() {
    return Array.from(this.items.values()).map((item) => ({
      ...item,
      variants: [...item.variants]
    }));
  }

  addProduct(product) {
    const valid = this._validateProductInput(product, true);
    const existing = this.items.get(valid.id);

    if (existing) {
      existing.name = valid.name;
      existing.price = valid.price;
      existing.quantity += valid.quantity;
      if (valid.image) existing.image = valid.image;
      if (valid.variants.length) existing.variants = valid.variants;
    } else {
      this.items.set(valid.id, valid);
    }

    this._revalidateDiscount();
    this._notifyAndRender();
    return this.getItems();
  }

  updateQuantity(productId, quantity) {
    const id = String(productId ?? "").trim();
    const qty = Number(quantity);

    if (!this.items.has(id)) {
      return false;
    }
    if (!Number.isFinite(qty)) {
      throw new Error("Quantity must be a valid number.");
    }
    if (qty <= 0) {
      return this.removeProduct(id);
    }
    if (!Number.isInteger(qty)) {
      throw new Error("Quantity must be an integer.");
    }

    const item = this.items.get(id);
    item.quantity = qty;
    this._revalidateDiscount();
    this._notifyAndRender();
    return true;
  }

  incrementQuantity(productId, step = 1) {
    const id = String(productId ?? "").trim();
    const item = this.items.get(id);
    if (!item || !Number.isInteger(step) || step < 1) return false;
    return this.updateQuantity(id, item.quantity + step);
  }

  decrementQuantity(productId, step = 1) {
    const id = String(productId ?? "").trim();
    const item = this.items.get(id);
    if (!item || !Number.isInteger(step) || step < 1) return false;
    return this.updateQuantity(id, item.quantity - step);
  }

  removeProduct(productId) {
    const id = String(productId ?? "").trim();
    const deleted = this.items.delete(id);
    if (deleted) {
      this._revalidateDiscount();
      this._notifyAndRender();
    }
    return deleted;
  }

  clearCart() {
    this.items.clear();
    this.appliedDiscount = null;
    this.discountMessage = null;
    this._notifyAndRender();
  }

  applyDiscount(code) {
    const normalizedCode = String(code ?? "").trim().toUpperCase();
    if (!normalizedCode) {
      this.discountMessage = { type: "error", text: "Please enter a promo code." };
      this.render();
      return { valid: false, code: null, message: this.discountMessage.text };
    }

    const rule = this.discounts[normalizedCode];
    if (!rule || typeof rule !== "object") {
      this.discountMessage = {
        type: "error",
        text: `Promo code "${normalizedCode}" is invalid.`
      };
      this.render();
      return { valid: false, code: normalizedCode, message: this.discountMessage.text };
    }

    const type = rule.type === "fixed" ? "fixed" : "percent";
    const value = Number(rule.value);
    if (!Number.isFinite(value) || value < 0) {
      this.discountMessage = {
        type: "error",
        text: `Promo code "${normalizedCode}" is misconfigured.`
      };
      this.render();
      return { valid: false, code: normalizedCode, message: this.discountMessage.text };
    }

    this.appliedDiscount = {
      code: normalizedCode,
      type,
      value
    };

    const label = type === "percent" ? `${value}% off` : `${this.formatMoney(value)} off`;
    this.discountMessage = {
      type: "success",
      text: `${normalizedCode} applied (${label})`
    };

    this._notifyAndRender();
    return { valid: true, code: normalizedCode, message: this.discountMessage.text };
  }

  removeDiscount() {
    this.appliedDiscount = null;
    this.discountMessage = null;
    this._notifyAndRender();
  }

  _revalidateDiscount() {
    if (this.isEmpty() && this.appliedDiscount) {
      this.appliedDiscount = null;
      this.discountMessage = null;
    }
  }

  getTotals() {
    let rawSubtotal = 0;
    let totalItemCount = 0;

    for (const item of this.items.values()) {
      rawSubtotal += item.price * item.quantity;
      totalItemCount += item.quantity;
    }

    const subtotal = this._roundMoney(rawSubtotal);

    let rawDiscount = 0;
    if (this.appliedDiscount && subtotal > 0) {
      if (this.appliedDiscount.type === "percent") {
        const clampedPercent = Math.min(100, Math.max(0, this.appliedDiscount.value));
        rawDiscount = subtotal * (clampedPercent / 100);
      } else {
        rawDiscount = Math.min(subtotal, this.appliedDiscount.value);
      }
    }

    const discount = this._roundMoney(Math.min(subtotal, Math.max(0, rawDiscount)));
    const shipping = this.isEmpty() ? 0 : this.shippingCost;
    const netAmount = this._roundMoney(Math.max(0, subtotal - discount));
    const taxAmount = this._roundMoney(netAmount * this.taxRate);
    const total = this._roundMoney(Math.max(0, netAmount + taxAmount + shipping));

    return {
      itemCount: totalItemCount,
      subtotal,
      discount,
      shipping,
      netAmount,
      taxRate: this.taxRate,
      taxAmount,
      total
    };
  }

  getState() {
    return {
      items: this.getItems(),
      appliedDiscount: this.appliedDiscount ? { ...this.appliedDiscount } : null,
      totals: this.getTotals(),
      currency: this.currency,
      isEmpty: this.isEmpty()
    };
  }

  buildOrderPayload() {
    const totals = this.getTotals();
    return {
      orderId: `QC-${Date.now().toString(36).toUpperCase()}`,
      createdAt: new Date().toISOString(),
      currency: this.currency,
      items: this.getItems(),
      discount: this.appliedDiscount ? { ...this.appliedDiscount } : null,
      totals,
      paymentStatus: "DEMO_READY"
    };
  }

  async completeDemoCheckout() {
    if (this.isEmpty() || this.isProcessing) return null;

    this.isProcessing = true;
    this.render();

    const orderPayload = this.buildOrderPayload();

    try {
      if (this.checkoutDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, this.checkoutDelayMs));
      }
      if (this.onCheckout) {
        await this.onCheckout(orderPayload);
      }
      this.lastOrder = {
        ...orderPayload,
        paymentStatus: "DEMO_COMPLETED"
      };
      this.clearCart();
      return this.lastOrder;
    } finally {
      this.isProcessing = false;
      this.render();
    }
  }

  _notifyAndRender() {
    if (this.onChange) {
      this.onChange(this.getState());
    }
    this.render();
  }

  render(target = null) {
    if (target) {
      this.container = typeof target === "string"
        ? document.querySelector(target)
        : target;
    }
    if (!this.container) return;

    const totals = this.getTotals();
    this.container.textContent = "";

    const layout = document.createElement("div");
    layout.className = "qc-layout";

    const cartCol = document.createElement("section");
    cartCol.setAttribute("aria-label", "Shopping Cart");

    const heading = document.createElement("h1");
    heading.className = "qc-cart-heading";
    heading.textContent = "Shopping Cart";
    cartCol.appendChild(heading);

    const list = document.createElement("div");
    list.className = "qc-items-list";

    if (this.isEmpty()) {
      const empty = document.createElement("div");
      empty.className = "qc-empty-state";
      empty.textContent = "Your shopping cart is empty.";
      list.appendChild(empty);
    } else {
      let rowIdx = 0;
      for (const item of this.items.values()) {
        const row = document.createElement("article");
        row.className = "qc-row";
        row.style.setProperty("--row-index", String(rowIdx));
        rowIdx += 1;

        const thumb = document.createElement("div");
        thumb.className = "qc-thumb";
        if (item.image) {
          const img = document.createElement("img");
          img.src = item.image;
          img.alt = item.name;
          img.addEventListener("error", () => {
            img.remove();
            thumb.appendChild(this._createThumbFallback(item.name));
          }, { once: true });
          thumb.appendChild(img);
        } else {
          thumb.appendChild(this._createThumbFallback(item.name));
        }

        const details = document.createElement("div");
        details.className = "qc-item-details";

        const topInfo = document.createElement("div");
        const nameEl = document.createElement("h2");
        nameEl.className = "qc-item-name";
        nameEl.textContent = item.name;
        topInfo.appendChild(nameEl);

        if (item.variants.length) {
          const metaEl = document.createElement("div");
          metaEl.className = "qc-item-meta";
          metaEl.textContent = item.variants.join("   ");
          topInfo.appendChild(metaEl);
        }

        const priceEl = document.createElement("div");
        priceEl.className = "qc-item-price";
        priceEl.textContent = this.formatMoney(item.price * item.quantity);
        topInfo.appendChild(priceEl);

        const stockEl = document.createElement("div");
        stockEl.className = `qc-item-stock${item.inStock ? "" : " is-delayed"}`;

        const iconSpan = document.createElement("span");
        iconSpan.setAttribute("aria-hidden", "true");
        iconSpan.textContent = item.inStock ? "✓" : "◔";

        const statusSpan = document.createElement("span");
        statusSpan.textContent = item.stockStatus;

        stockEl.append(iconSpan, statusSpan);
        details.append(topInfo, stockEl);

        const controls = document.createElement("div");
        controls.className = "qc-row-controls";

        const select = document.createElement("select");
        select.className = "qc-qty-select";
        select.setAttribute("aria-label", `Quantity for ${item.name}`);

        const maxOption = Math.max(10, item.quantity + 2);
        for (let q = 1; q <= maxOption; q += 1) {
          const opt = document.createElement("option");
          opt.value = String(q);
          opt.textContent = String(q);
          if (q === item.quantity) {
            opt.selected = true;
          }
          select.appendChild(opt);
        }

        select.addEventListener("change", (event) => {
          const nextQty = Number(event.target.value);
          this.updateQuantity(item.id, nextQty);
        });

        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "qc-remove-btn";
        removeBtn.setAttribute("aria-label", `Remove ${item.name}`);
        removeBtn.textContent = "✕";
        removeBtn.addEventListener("click", () => this.removeProduct(item.id));

        controls.append(select, removeBtn);
        row.append(thumb, details, controls);
        list.appendChild(row);
      }
    }

    cartCol.appendChild(list);

    const summaryCard = document.createElement("aside");
    summaryCard.className = `qc-summary-card${this.isProcessing ? " is-submitting" : ""}`;
    summaryCard.setAttribute("aria-label", "Order summary");

    const summaryTitle = document.createElement("h2");
    summaryTitle.className = "qc-summary-heading";
    summaryTitle.textContent = "Order summary";
    summaryCard.appendChild(summaryTitle);

    summaryCard.appendChild(
      this._buildSummaryRow("Subtotal", this.formatMoney(totals.subtotal))
    );

    if (totals.discount > 0) {
      summaryCard.appendChild(
        this._buildSummaryRow("Discount", `−${this.formatMoney(totals.discount)}`, true, false, true)
      );
    }

    summaryCard.appendChild(
      this._buildSummaryRow(
        "Shipping estimate",
        this.formatMoney(totals.shipping),
        false,
        "Estimated shipping fee (demo)"
      )
    );

    summaryCard.appendChild(
      this._buildSummaryRow(
        `Tax estimate (${Math.round(totals.taxRate * 10000) / 100}%)`,
        this.formatMoney(totals.taxAmount),
        false,
        "Calculated on net merchandise amount"
      )
    );

    const promoBox = document.createElement("div");
    promoBox.className = "qc-promo-box";

    const promoForm = document.createElement("div");
    promoForm.className = "qc-promo-form";

    const promoInput = document.createElement("input");
    promoInput.type = "text";
    promoInput.className = "qc-promo-input";
    promoInput.placeholder = "Promo code";
    promoInput.setAttribute("aria-label", "Enter promo code");
    if (this.appliedDiscount) {
      promoInput.value = this.appliedDiscount.code;
    }

    const promoBtn = document.createElement("button");
    promoBtn.type = "button";
    promoBtn.className = "qc-promo-btn";
    promoBtn.textContent = "Apply";
    promoBtn.disabled = this.isEmpty() || this.isProcessing;
    promoBtn.addEventListener("click", () => this.applyDiscount(promoInput.value));

    promoInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !this.isEmpty() && !this.isProcessing) {
        e.preventDefault();
        this.applyDiscount(promoInput.value);
      }
    });

    promoForm.append(promoInput, promoBtn);
    promoBox.appendChild(promoForm);

    if (this.discountMessage) {
      const msgRow = document.createElement("div");
      msgRow.className = `qc-promo-msg ${this.discountMessage.type === "success" ? "is-success" : "is-error"}`;

      const msgText = document.createElement("span");
      msgText.textContent = this.discountMessage.text;
      msgRow.appendChild(msgText);

      if (this.appliedDiscount) {
        const clearCode = document.createElement("button");
        clearCode.type = "button";
        clearCode.className = "qc-link-btn";
        clearCode.textContent = "Remove";
        clearCode.addEventListener("click", () => this.removeDiscount());
        msgRow.appendChild(clearCode);
      }

      promoBox.appendChild(msgRow);
    }

    summaryCard.appendChild(promoBox);

    const totalRow = document.createElement("div");
    totalRow.className = "qc-total-row";

    const totalLabel = document.createElement("span");
    totalLabel.textContent = "Order total";

    const totalVal = document.createElement("span");
    totalVal.textContent = this.formatMoney(totals.total);

    totalRow.append(totalLabel, totalVal);
    summaryCard.appendChild(totalRow);

    const checkoutBtn = document.createElement("button");
    checkoutBtn.type = "button";
    checkoutBtn.className = `qc-checkout-btn${this.isProcessing ? " is-submitting" : ""}`;
    checkoutBtn.disabled = this.isEmpty() || this.isProcessing;

    if (this.isProcessing) {
      const spinner = document.createElement("span");
      spinner.className = "qc-spinner";
      spinner.setAttribute("aria-hidden", "true");
      const label = document.createElement("span");
      label.textContent = "Checking out...";
      checkoutBtn.append(spinner, label);
    } else {
      checkoutBtn.textContent = "Checkout";
    }

    checkoutBtn.addEventListener("click", () => this.completeDemoCheckout());
    summaryCard.appendChild(checkoutBtn);

    const footerActions = document.createElement("div");
    footerActions.className = "qc-footer-actions";

    const netInfo = document.createElement("span");
    netInfo.textContent = `Net: ${this.formatMoney(totals.netAmount)}`;

    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "qc-clear-link";
    clearBtn.textContent = "Clear cart";
    clearBtn.disabled = this.isEmpty() || this.isProcessing;
    clearBtn.addEventListener("click", () => this.clearCart());

    footerActions.append(netInfo, clearBtn);
    summaryCard.appendChild(footerActions);

    layout.append(cartCol, summaryCard);
    this.container.appendChild(layout);
    this._renderOrderModal();
  }

  _createThumbFallback(name) {
    const box = document.createElement("div");
    box.className = "qc-thumb-fallback";
    box.textContent = name.slice(0, 2).toUpperCase();
    return box;
  }

  _buildSummaryRow(labelText, valueText, boldLabel = false, tooltip = "", isDiscount = false) {
    const row = document.createElement("div");
    row.className = "qc-summary-row";

    const label = document.createElement("span");
    label.className = "qc-summary-label";
    if (boldLabel) {
      label.style.color = "#ffffff";
      label.style.fontWeight = "500";
    }
    label.textContent = labelText;

    if (tooltip) {
      const dot = document.createElement("span");
      dot.className = "qc-help-dot";
      dot.textContent = "?";
      dot.title = tooltip;
      dot.setAttribute("aria-label", tooltip);
      label.appendChild(dot);
    }

    const val = document.createElement("span");
    val.className = `qc-summary-val${isDiscount ? " is-discount" : ""}`;
    val.textContent = valueText;

    row.append(label, val);
    return row;
  }

  _renderOrderModal() {
    const prev = document.getElementById("qc-demo-modal");
    if (prev) prev.remove();
    if (!this.lastOrder) return;

    const backdrop = document.createElement("div");
    backdrop.id = "qc-demo-modal";
    backdrop.className = "qc-modal-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");

    const card = document.createElement("div");
    card.className = "qc-modal-card";

    const title = document.createElement("h3");
    title.className = "qc-modal-title";
    title.textContent = "Demo order created";

    const copy = document.createElement("p");
    copy.className = "qc-modal-copy";
    copy.textContent =
      "Demo mode only. No payment was taken; the order payload is ready for your payment provider.";

    const box = document.createElement("div");
    box.className = "qc-modal-box";
    box.textContent = `${this.lastOrder.orderId} · ${this.formatMoney(this.lastOrder.totals.total)}`;

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "qc-checkout-btn";
    closeBtn.textContent = "Close";
    closeBtn.addEventListener("click", () => {
      this.lastOrder = null;
      this.render();
    });

    card.append(title, copy, box, closeBtn);
    backdrop.appendChild(card);
    document.body.appendChild(backdrop);
  }
}

if (typeof window !== "undefined") {
  window.QuickCheckout = QuickCheckout;
}
