const bagCount = document.querySelector("#bag-count");
const toast = document.querySelector(".toast");
const bagButton = document.querySelector(".bag-button");
const cartDialog = document.querySelector(".cart-dialog");
const cartClose = document.querySelector(".cart-close");
const cartItems = document.querySelector(".cart-items");
const cartTotal = document.querySelector("#cart-total");
const checkoutButton = document.querySelector(".checkout-button");
const checkoutDialog = document.querySelector(".checkout-dialog");
const checkoutClose = document.querySelector(".checkout-close");
const checkoutForm = document.querySelector(".checkout-form");
const addressForm = document.querySelector(".address-form");
const checkoutStatus = document.querySelector(".checkout-status");
const checkoutSubmit = document.querySelector(".checkout-submit");
const accountButton = document.querySelector(".account-button");
const headerSignoutButton = document.querySelector(".header-signout-button");
const headerAddItemButton = document.querySelector(".header-add-item-button");
const authDialog = document.querySelector(".auth-dialog");
const authClose = document.querySelector(".auth-close");
const authTabs = document.querySelectorAll(".auth-tab");
const authForm = document.querySelector(".auth-form");
const authTitle = document.querySelector("#auth-title");
const authError = document.querySelector(".auth-error");
const authSubmit = document.querySelector(".auth-submit");
const signupField = document.querySelector(".signup-field");
const authSession = document.querySelector(".auth-session");
const authUserName = document.querySelector(".auth-user-name");
const signoutButton = document.querySelector(".signout-button");
const themeToggle = document.querySelector(".theme-toggle");
const themeIcon = document.querySelector(".theme-icon");
const adminPanel = document.querySelector("#admin-panel");
const adminProductList = document.querySelector(".admin-product-list");
const adminStatus = document.querySelector(".admin-status");
const adminAddButton = document.querySelector(".admin-add-button");
const productDialog = document.querySelector(".product-dialog");
const productDialogTitle = document.querySelector("#product-dialog-title");
const productDialogClose = document.querySelector(".product-dialog-close");
const productForm = document.querySelector(".product-form");
const productFormError = document.querySelector(".product-form-error");
const productFormSubmit = document.querySelector(".product-form-submit");
const variantRows = document.querySelector(".variant-rows");
const addVariantButton = document.querySelector(".add-variant-button");
let authMode = "signin";
const cart = new Map();
let toastTimer;
let editingProductId = null;

async function loadAddresses() {
  const select = checkoutForm.elements.address_id;
  select.replaceChildren(new Option("Select an address", ""));
  const addresses = await window.dropshippingApi.addresses();
  const items = addresses.results || addresses;
  items.forEach((address) => {
    const option = new Option(
      `${address.label}: ${address.recipient_name}, ${address.line1}`,
      address.id,
    );
    option.selected = address.is_default;
    select.append(option);
  });
}

function requireAuthenticatedAdmin() {
  const user = getStoredUser();
  if (!user || user.role !== "admin") {
    throw new Error("An administrator account is required.");
  }
  if (!window.dropshippingApi.getAccessToken()) {
    throw new Error("Authentication credentials are missing. Please sign in again.");
  }
}

async function openCheckout() {
  if (!getStoredUser()) {
    cartDialog.close();
    checkoutStatus.textContent =
      "Enter your email and address. We will create your account automatically.";
    addressForm.elements.email.required = true;
    addressForm.elements.email.closest("label").hidden = false;
  }
  if (getStoredUser()) {
    checkoutStatus.textContent = "";
    addressForm.elements.email.required = false;
    addressForm.elements.email.closest("label").hidden = true;
  }
  checkoutDialog.showModal();
  try {
    await loadAddresses();
  } catch (error) {
    checkoutStatus.textContent = error.message;
  }
}

addressForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = addressForm.querySelector(".add-address-button");
  submit.disabled = true;
  try {
    const payload = Object.fromEntries(new FormData(addressForm));
    const guestEmail = payload.email;
    let guestAccountCreated = false;
    if (!getStoredUser()) {
      const normalizedEmail = String(guestEmail || "").trim().toLowerCase();
      if (!normalizedEmail) throw new Error("Email is required.");
      const username = normalizedEmail
        .split("@")[0]
        .replace(/[^a-zA-Z0-9_-]/g, "")
        .slice(0, 40) || `guest-${Date.now()}`;
      const password =
        typeof crypto.randomUUID === "function"
          ? `Guest-${crypto.randomUUID()}!`
          : `Guest-${Date.now()}-${Math.random().toString(36).slice(2)}!`;
      const auth = await window.dropshippingApi.signup({
        username,
        email: normalizedEmail,
        password,
        role: "customer",
      });
      window.dropshippingApi.saveSession(auth);
      guestAccountCreated = true;
      updateAccountState();
      addressForm.elements.email.value = normalizedEmail;
    }
    delete payload.email;
    payload.country = payload.country.toUpperCase();
    payload.is_default = addressForm.elements.is_default.checked;
    await window.dropshippingApi.createAddress(payload);
    addressForm.reset();
    await loadAddresses();
    checkoutStatus.textContent = "Address saved.";
    if (guestAccountCreated) {
      checkoutStatus.textContent =
        "Account created and address saved. Review the address and place your order.";
    }
  } catch (error) {
    checkoutStatus.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
});

checkoutClose.addEventListener("click", () => checkoutDialog.close());
checkoutDialog.addEventListener("click", (event) => {
  if (event.target === checkoutDialog) checkoutDialog.close();
});
checkoutForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  checkoutSubmit.disabled = true;
  checkoutStatus.textContent = "Creating order…";
  try {
    const items = [...cart].map(([, item]) => ({
      product_id: item.productId,
      quantity: item.quantity,
    }));
    if (items.some((item) => !item.product_id)) {
      throw new Error("One or more bag items are no longer available.");
    }
    const order = await window.dropshippingApi.checkout(
      items,
      Number(checkoutForm.elements.address_id.value),
      `checkout-${typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`}`,
    );
    const currency = [...cart.values()][0]?.currency || "PHP";
    checkoutStatus.textContent = "Creating payment intent…";
    const payment = await window.dropshippingApi.createPaymentIntent(
      order.id,
      "provider",
      currency,
    );
    await window.dropshippingApi.confirmPayment(payment.id);
    cart.clear();
    saveCart();
    renderCart();
    checkoutStatus.textContent = `Order #${order.id} and payment confirmed.`;
    setTimeout(() => checkoutDialog.close(), 1800);
  } catch (error) {
    checkoutStatus.textContent = error.message;
  } finally {
    checkoutSubmit.disabled = false;
  }
});
let skuWasEdited = false;

function generateSku() {
  const name = productForm.elements.name.value.trim();
  const color = String(productForm.elements.colors.value || "")
    .trim()
    .split(/\s+/)[0] || "";
  const size = [...productForm.querySelectorAll('[name="size"]:checked')]
    .map((checkbox) => checkbox.value)
    .join("-");
  const base = [name, color, size]
    .filter(Boolean)
    .join("-")
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .toUpperCase();
  return base || "PRODUCT";
}

function updateGeneratedSku() {
  if (!skuWasEdited) productForm.elements.sku.value = generateSku();
}

productForm.elements.name.addEventListener("input", updateGeneratedSku);
productForm.elements.colors.addEventListener("input", updateGeneratedSku);
productForm.querySelectorAll('[name="size"]').forEach((checkbox) => {
  checkbox.addEventListener("change", updateGeneratedSku);
});
productForm.elements.sku.addEventListener("input", () => {
  skuWasEdited = productForm.elements.sku.value.trim() !== "";
});

const shippingDefaults = {
  Shirts: { weight_grams: 225, package_length: 30, package_width: 21, package_height: 2 },
  Pants: { weight_grams: 1700, package_length: 35, package_width: 27, package_height: 11 },
  Footwear: { weight_grams: 1450, package_length: 34, package_width: 24, package_height: 14 },
  Others: { weight_grams: 225, package_length: 30, package_width: 21, package_height: 2 },
};

function applyShippingDefaults(type) {
  const defaults = shippingDefaults[type] || shippingDefaults.Others;
  productForm.elements.weight_grams.value = defaults.weight_grams;
  productForm.elements.package_length.value = defaults.package_length;
  productForm.elements.package_width.value = defaults.package_width;
  productForm.elements.package_height.value = defaults.package_height;
}

function defaultsForType(type) {
  return shippingDefaults[type] || shippingDefaults.Others;
}

function addVariantRow(variant = {}) {
  const previousRow = variantRows.lastElementChild;
  const inherited = previousRow
    ? {
        size: previousRow.querySelector('[name="variant_size"]').value,
        color: previousRow.querySelector('[name="variant_color"]').value,
        cost_price: previousRow.querySelector('[name="variant_cost_price"]').value,
        selling_price: previousRow.querySelector('[name="variant_selling_price"]').value,
        stock_quantity: previousRow.querySelector('[name="variant_stock_quantity"]').value,
      }
    : {};
  const values = Object.keys(variant).length ? variant : inherited;
  const row = document.createElement("div");
  row.className = "variant-row";
  row.innerHTML = `
    <label>Size
      <select name="variant_size">
        <option value="">No size</option>
        ${["XXS", "XS", "S", "M", "L", "XL", "XXL"]
          .map((size) => `<option value="${size}">${size}</option>`)
          .join("")}
      </select>
    </label>
    <label>Color<input name="variant_color" /></label>
    <label>SKU<input name="variant_sku" required /></label>
    <label>Cost price<input name="variant_cost_price" type="number" min="0" step="0.01" /></label>
    <label>Selling price<input name="variant_selling_price" type="number" min="0" step="0.01" required /></label>
    <label>Stock quantity<input name="variant_stock_quantity" type="number" min="0" step="1" value="0" /></label>
    <button class="remove-variant-button" type="button">Remove variant</button>
  `;
  row.querySelector('[name="variant_size"]').value = values.size || "";
  row.querySelector('[name="variant_color"]').value = values.color || "";
  row.querySelector('[name="variant_sku"]').value =
    variant.sku ||
    (previousRow ? generateVariantSku(values) : "");
  row.querySelector('[name="variant_cost_price"]').value = values.cost_price || "";
  row.querySelector('[name="variant_selling_price"]').value = values.selling_price || "";
  row.querySelector('[name="variant_stock_quantity"]').value =
    values.stock_quantity ?? 0;
  row.querySelector(".remove-variant-button").addEventListener("click", () => row.remove());
  variantRows.append(row);

  const skuInput = row.querySelector('[name="variant_sku"]');
  const refreshSku = () => {
    if (row.dataset.skuEdited !== "true") {
      skuInput.value = generateVariantSku({
        color: row.querySelector('[name="variant_color"]').value,
        size: row.querySelector('[name="variant_size"]').value,
      });
    }
  };
  skuInput.addEventListener("input", () => {
    row.dataset.skuEdited = "true";
  });
  row.querySelector('[name="variant_color"]').addEventListener("input", refreshSku);
  row.querySelector('[name="variant_size"]').addEventListener("change", refreshSku);
}

function generateVariantSku(values) {
  const productSku = productForm.elements.sku.value.trim();
  const color = values.color || "";
  const size = values.size || "";
  const suffix = [color, size].filter(Boolean).join("-");
  return [productSku || "PRODUCT", suffix].filter(Boolean).join("-").toUpperCase();
}

function getStoredUser() {
  const storedUser =
    window.localStorage.getItem("dropshippingUser") ||
    window.sessionStorage.getItem("dropshippingUser");
  if (!storedUser) return null;
  try {
    return JSON.parse(storedUser);
  } catch {
    window.dropshippingApi.clearSession();
    return null;
  }
}

function getBagKey() {
  const user = getStoredUser();
  return `caught-on-bag:${user ? `user-${user.id || user.username}` : "guest"}`;
}

function getProductPrice(product) {
  const rawPrice = product.selling_price ?? product.price ?? product.discounted_price ?? 0;
  const price = Number(rawPrice);
  return Number.isFinite(price) ? price : 0;
}

function getProductImageUrl(product) {
  const urls = [
    product.image_url,
    ...(Array.isArray(product.uploaded_image_urls) ? product.uploaded_image_urls : []),
    ...(Array.isArray(product.images) ? product.images : []),
  ].filter((url) => typeof url === "string" && url.trim());
  const url = urls[0];
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  return `${window.dropshippingApi.baseUrl}/${url.replace(/^\/+/, "")}`;
}

function showImageFallback(image, fallbackText = "No image") {
  image.addEventListener("error", () => {
    const fallback = document.createElement("div");
    fallback.className = "admin-product-placeholder";
    fallback.textContent = fallbackText;
    image.replaceWith(fallback);
  }, { once: true });
}

function saveCart() {
  try {
    window.localStorage.setItem(getBagKey(), JSON.stringify([...cart]));
  } catch (error) {
    console.warn("Could not save bag items.", error);
  }
}

function loadCart() {
  cart.clear();
  try {
    const saved = JSON.parse(window.localStorage.getItem(getBagKey()) || "[]");
    if (!Array.isArray(saved)) throw new Error("Invalid bag data");
    saved.forEach(([name, item]) => {
      if (
        typeof name === "string" &&
        item &&
        Number.isFinite(Number(item.price)) &&
        Number.isInteger(item.quantity) &&
        item.quantity > 0
      ) {
        cart.set(name, {
          price: Number(item.price),
          currency: item.currency || "PHP",
          productId: item.productId || null,
          quantity: item.quantity,
        });
      }
    });
  } catch (error) {
    console.warn("Could not restore bag items.", error);
  }
  bagCount.textContent = [...cart.values()].reduce((sum, item) => sum + item.quantity, 0);
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const isDark = theme === "dark";
  themeToggle.setAttribute("aria-label", `Switch to ${isDark ? "light" : "dark"} mode`);
  themeToggle.setAttribute("title", `Switch to ${isDark ? "light" : "dark"} mode`);
}

applyTheme(document.documentElement.dataset.theme || "light");
themeToggle.addEventListener("click", () => {
  const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(nextTheme);
  try {
    localStorage.setItem("caught-on-theme", nextTheme);
  } catch (_) {
    // Theme still applies for the current page if storage is unavailable.
  }
});

function setAuthMode(mode) {
  authMode = mode;
  authTabs.forEach((tab) => {
    const active = tab.dataset.authMode === mode;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  authTitle.textContent = mode === "signin" ? "Sign in" : "Create account";
  authSubmit.textContent = mode === "signin" ? "Sign in" : "Sign up";
  signupField.hidden = mode !== "signup";
  signupField.querySelector("input").required = mode === "signup";
  authForm.querySelector('[name="password"]').autocomplete =
    mode === "signin" ? "current-password" : "new-password";
  authError.textContent = "";
}

function updateAccountState() {
  const user = getStoredUser();
  accountButton.hidden = Boolean(user);
  headerSignoutButton.hidden = !user;
  headerAddItemButton.hidden = user?.role !== "admin";
  authSession.hidden = !user;
  authForm.hidden = Boolean(user);
  document.querySelector(".auth-tabs").hidden = Boolean(user);
  authUserName.textContent = user ? user.username : "";
  loadCart();
  adminPanel.hidden = user?.role !== "admin";
  if (user?.role === "admin") loadAdminProducts();
}

function formatCartPrice(price, currency = "PHP") {
  const amount = Number(price);
  return `${currency} ${Number.isFinite(amount) ? amount.toFixed(2) : "0.00"}`;
}

async function loadAdminProducts() {
  try {
    if (!window.dropshippingApi.getAccessToken()) {
      throw new Error("Please sign in again to load admin products.");
    }
    adminStatus.textContent = "Loading products…";
    const data = await window.dropshippingApi.adminProducts();
    const products = data.results || data;
    adminProductList.replaceChildren();
    if (!Array.isArray(products) || !products.length) {
      adminStatus.textContent = "No products yet.";
      return;
    }
    adminStatus.textContent = `${products.length} product${products.length === 1 ? "" : "s"}`;
    products.forEach((product) => adminProductList.append(createAdminProductRow(product)));
  } catch (error) {
    adminStatus.textContent = error.message;
  }
}

function createAdminProductRow(product) {
  const row = document.createElement("div");
  row.className = "admin-product-row";

  const imageUrl = getProductImageUrl(product);
  const image = imageUrl
    ? Object.assign(document.createElement("img"), {
        src: imageUrl,
        alt: product.name,
      })
    : Object.assign(document.createElement("div"), {
        className: "admin-product-placeholder",
        textContent: "No image",
      });
  if (imageUrl) showImageFallback(image);

  const details = document.createElement("div");
  details.innerHTML = "<h3></h3><p></p>";
  details.querySelector("h3").textContent = product.name;
  details.querySelector("p").textContent =
    `${product.currency || "PHP"} ${getProductPrice(product).toFixed(2)} • ${product.status || (product.is_active ? "active" : "draft")} • Stock: ${product.total_stock ?? product.stock_quantity ?? product.stock ?? 0} • Uploaded by ${product.uploaded_by_name || "Unknown"}`;

  const actions = document.createElement("div");
  actions.className = "admin-product-actions";
  const edit = document.createElement("button");
  edit.type = "button";
  edit.textContent = "Edit";
  edit.addEventListener("click", () => openProductForm(product));
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.textContent = product.is_active ? "Deactivate" : "Activate";
  toggle.addEventListener("click", async () => {
    try {
      await window.dropshippingApi.updateProduct(product.id, {
        is_active: !product.is_active,
      });
      await loadAdminProducts();
      await loadLiveCatalog();
    } catch (error) {
      adminStatus.textContent = error.message;
    }
  });
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "delete-product";
  remove.textContent = "Delete";
  remove.addEventListener("click", async () => {
    if (!window.confirm(`Delete "${product.name}"?`)) return;
    try {
      await window.dropshippingApi.deleteProduct(product.id);
      await loadAdminProducts();
      await loadLiveCatalog();
    } catch (error) {
      adminStatus.textContent = error.message;
    }
  });
  actions.append(edit, toggle, remove);
  row.append(image, details, actions);
  return row;
}

function openProductForm(product = null) {
  try {
    requireAuthenticatedAdmin();
  } catch (error) {
    productFormError.textContent = error.message;
    productDialog.showModal();
    return;
  }
  editingProductId = product?.id || null;
  productForm.reset();
  skuWasEdited = Boolean(product?.sku);
  const currentUser = getStoredUser();
  productForm.elements.uploaded_by.value = currentUser?.username || "";
  productDialogTitle.textContent = product ? "Edit item" : "Add item";
  productFormSubmit.textContent = product ? "Save changes" : "Add item";
  productFormError.textContent = "";
  variantRows.replaceChildren();
  applyShippingDefaults(product?.type || "Others");
  const existingVariants = product?.variants_detail || product?.variants || [];
  if (existingVariants.length) {
    existingVariants.forEach(addVariantRow);
  }
  if (product) {
    productForm.elements.name.value = product.name;
    productForm.elements.description.value = product.description;
    productForm.elements.currency.value = product.currency || "PHP";
    productForm.elements.status.value = product.status || "draft";
    productForm.elements.original_price.value = product.original_price;
    productForm.elements.discounted_price.value = product.discounted_price || "";
    productForm.elements.selling_price.value = product.selling_price;
    productForm.elements.cost_price.value = product.cost_price || "";
    productForm.elements.sku.value = product.sku || "";
    productForm.elements.tags.value = (product.tags || []).join(" ");
    const selectedSizes = Array.isArray(product.size)
      ? product.size
      : product.size
        ? [product.size]
        : [];
    productForm.querySelectorAll('[name="size"]').forEach((checkbox) => {
      checkbox.checked = selectedSizes.includes(checkbox.value);
    });
    productForm.elements.colors.value = (product.colors || []).join(" ");
    productForm.elements.sex.value = product.sex || "Unisex";
    productForm.elements.type.value = product.type || "Others";
    productForm.elements.other_type.value = product.other_type || "";
    productForm.elements.vibe.value = product.vibe || "None";
    productForm.elements.stock_quantity.value = product.stock_quantity ?? 0;
    productForm.elements.uploaded_images.value = "";
    productForm.elements.store_link.value = product.store_link || "";
    productForm.elements.approx_deliver.value = product.approx_deliver || "";
    productForm.elements.supplier_name.value = product.supplier_name || "";
    productForm.elements.supplier_url.value = product.supplier_url || "";
    productForm.elements.supplier_product_id.value = product.supplier_product_id || "";
    productForm.elements.shipping_cost.value = product.shipping_cost || "";
    productForm.elements.free_shipping.checked = Boolean(product.free_shipping);
    productForm.elements.delivery_min_days.value = product.delivery_min_days ?? "";
    productForm.elements.delivery_max_days.value = product.delivery_max_days ?? "";
    productForm.elements.weight_grams.value =
      product.weight_grams ?? defaultsForType(product.type).weight_grams;
    productForm.elements.package_length.value =
      product.package_length ?? defaultsForType(product.type).package_length;
    productForm.elements.package_width.value =
      product.package_width ?? defaultsForType(product.type).package_width;
    productForm.elements.package_height.value =
      product.package_height ?? defaultsForType(product.type).package_height;
    productForm.elements.meta_title.value = product.meta_title || "";
    productForm.elements.meta_description.value = product.meta_description || "";
    productForm.elements.is_active.checked = product.is_active;
    applyShippingDefaults(product.type || "Others");
    productForm.elements.uploaded_by.value = product.uploaded_by_name || currentUser?.username || "";
  } else {
    updateGeneratedSku();
  }
  productForm.elements.image.value = "";
  productDialog.showModal();
}

adminAddButton.addEventListener("click", () => openProductForm());
headerAddItemButton.addEventListener("click", () => openProductForm());
productForm.elements.type.addEventListener("change", (event) => {
  applyShippingDefaults(event.target.value);
});
productDialogClose.addEventListener("click", () => productDialog.close());
addVariantButton.addEventListener("click", () => addVariantRow());
productDialog.addEventListener("click", (event) => {
  if (event.target === productDialog) productDialog.close();
});
productForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    requireAuthenticatedAdmin();
  } catch (error) {
    productFormError.textContent = error.message;
    return;
  }
  productFormError.textContent = "";
  productFormSubmit.disabled = true;
  const formData = new FormData(productForm);
  formData.delete("uploaded_by");
  formData.delete("uploaded_ip");
  if (!formData.get("image")?.size) formData.delete("image");
  const uploadedImages = [...productForm.elements.uploaded_images.files];
  formData.delete("uploaded_images");
  uploadedImages.forEach((file) => formData.append("uploaded_images", file));
  const variants = [...variantRows.querySelectorAll(".variant-row")].map((row) => ({
    size: row.querySelector('[name="variant_size"]').value,
    color: row.querySelector('[name="variant_color"]').value,
    sku: row.querySelector('[name="variant_sku"]').value,
    cost_price: row.querySelector('[name="variant_cost_price"]').value || null,
    selling_price: row.querySelector('[name="variant_selling_price"]').value,
    stock_quantity: row.querySelector('[name="variant_stock_quantity"]').value || 0,
  })).filter((variant) => variant.sku && variant.selling_price);
  formData.set("variants", JSON.stringify(variants));
  const image = productForm.elements.image.files[0];
  const invalidImage = [...uploadedImages, ...(image ? [image] : [])].find(
    (file) => file.size > 5 * 1024 * 1024,
  );
  if (invalidImage) {
    productFormError.textContent = "Each image must be 5 MB or smaller.";
    productFormSubmit.disabled = false;
    return;
  }
  formData.set("is_active", productForm.elements.is_active.checked ? "true" : "false");
  const sizes = [...productForm.querySelectorAll('[name="size"]:checked')].map(
    (checkbox) => checkbox.value,
  );
  formData.set("size", JSON.stringify(sizes));
  const colors = String(formData.get("colors") || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  formData.set("colors", JSON.stringify(colors));
  const tags = String(formData.get("tags") || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  formData.set("tags", JSON.stringify(tags));
  formData.set(
    "free_shipping",
    productForm.elements.free_shipping.checked ? "true" : "false",
  );
  ["cost_price", "shipping_cost"].forEach((field) => {
    if (!formData.get(field)) formData.delete(field);
  });
  [
    "delivery_min_days",
    "delivery_max_days",
    "weight_grams",
    "package_length",
    "package_width",
    "package_height",
  ].forEach((field) => {
    if (!formData.get(field)) formData.delete(field);
  });

  try {
    if (editingProductId) {
      await window.dropshippingApi.updateProduct(editingProductId, formData, "PATCH");
    } else {
      await window.dropshippingApi.createProduct(formData);
    }
    productDialog.close();
    await loadAdminProducts();
    await loadLiveCatalog();
  } catch (error) {
    productFormError.textContent = error.message;
  } finally {
    productFormSubmit.disabled = false;
  }
});

accountButton.addEventListener("click", () => {
  setAuthMode("signin");
  updateAccountState();
  if (!window.localStorage.getItem("dropshippingUser")) authDialog.showModal();
});
authClose.addEventListener("click", () => authDialog.close());
authDialog.addEventListener("click", (event) => {
  if (event.target === authDialog) authDialog.close();
});
authTabs.forEach((tab) => tab.addEventListener("click", () => setAuthMode(tab.dataset.authMode)));
authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  authError.textContent = "";
  authSubmit.disabled = true;

  const formData = new FormData(authForm);
  const payload = {
    username: formData.get("username").trim(),
    password: formData.get("password"),
  };
  if (authMode === "signup") payload.email = formData.get("email").trim();
  payload.role = "customer";

  try {
    const auth =
      authMode === "signin"
        ? await window.dropshippingApi.signin(payload)
        : await window.dropshippingApi.signup(payload);
    window.dropshippingApi.saveSession(auth);
    updateAccountState();
    authDialog.close();
    toast.textContent = `Welcome, ${auth.user.username}`;
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 2600);
  } catch (error) {
    authError.textContent = error.message;
  } finally {
    authSubmit.disabled = false;
  }
});
signoutButton.addEventListener("click", () => {
  window.dropshippingApi.clearSession();
  updateAccountState();
  authDialog.close();
  toast.textContent = "Signed out";
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2200);
});
headerSignoutButton.addEventListener("click", () => {
  window.dropshippingApi.clearSession();
  updateAccountState();
  toast.textContent = "Signed out";
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2200);
});

function createProductCard(product) {
  const article = document.createElement("article");
  article.className = "product-card";

  const image = document.createElement("div");
  image.className = "product-image image-one";

  const imageUrl = getProductImageUrl(product);
  if (imageUrl) {
    const photo = document.createElement("img");
    photo.src = imageUrl;
    photo.alt = product.name;
    photo.loading = "lazy";
    photo.className = "api-product-image";
    showImageFallback(photo, "Image unavailable");
    image.append(photo);
  } else {
    const placeholder = document.createElement("div");
    placeholder.className = "lamp";
    image.append(placeholder);
  }

  const info = document.createElement("div");
  info.className = "product-info";
  info.innerHTML = `<div><h3></h3><p></p></div><strong></strong>`;
  info.querySelector("h3").textContent = product.name;
  info.querySelector("p").textContent = product.description || "Trending supplier find";
  info.querySelector("strong").textContent =
    `${product.currency || "PHP"} ${getProductPrice(product).toFixed(2)}`;

  const button = document.createElement("button");
  button.className = "add-button";
  button.dataset.product = product.name;
  button.dataset.price = String(getProductPrice(product));
  button.dataset.currency = product.currency || "PHP";
  button.dataset.productId = product.id;
  button.innerHTML = `
    <span>Add to bag</span>
    <svg class="tote-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 8h14l1 12H4L5 8Z"></path>
      <path d="M9 8V6a3 3 0 0 1 6 0v2"></path>
    </svg>
  `;
  button.addEventListener("click", () => addToCart(button));

  article.append(image, info, button);
  return article;
}

function addToCart(button) {
  const name = button.dataset.product;
  const existing = cart.get(name);
  const price = Number(button.dataset.price);
  const currency = button.dataset.currency || "PHP";
  const productId = Number(button.dataset.productId) || null;
  cart.set(name, {
    price: Number.isFinite(price) ? price : 0,
    currency,
    productId,
    quantity: existing ? existing.quantity + 1 : 1,
  });
  bagCount.textContent = [...cart.values()].reduce((sum, item) => sum + item.quantity, 0);
  saveCart();
  renderCart();
  toast.textContent = `${name} added to your bag`;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2200);
}

document.querySelectorAll(".add-button").forEach((button) => {
  button.addEventListener("click", () => addToCart(button));
});

async function loadLiveCatalog() {
  try {
    const data = await window.dropshippingApi.products();
    const products = data.results || data;
    if (!Array.isArray(products) || !products.length) return;

    const grid = document.querySelector(".product-grid");
    grid.replaceChildren(...products.map(createProductCard));
  } catch (error) {
    console.warn("Live catalog unavailable; showing the local preview catalog.", error);
  }
}

function renderCart() {
  cartItems.replaceChildren();
  let total = 0;

  if (!cart.size) {
    cartItems.innerHTML = '<p class="empty-cart">Your bag is empty.</p>';
  }

  cart.forEach((item, name) => {
    total += item.price * item.quantity;
    const row = document.createElement("div");
    row.className = "cart-item";
    row.innerHTML = `<span>${name}<br><small>Qty ${item.quantity}</small></span><strong>${formatCartPrice(item.price * item.quantity, item.currency)}</strong><button aria-label="Remove ${name}">Remove</button>`;
    row.querySelector("button").addEventListener("click", () => {
      cart.delete(name);
      bagCount.textContent = [...cart.values()].reduce((sum, entry) => sum + entry.quantity, 0);
      saveCart();
      renderCart();
    });
    cartItems.append(row);
  });

  cartTotal.textContent = formatCartPrice(total, [...cart.values()][0]?.currency || "PHP");
  checkoutButton.disabled = !cart.size;
}

bagButton.addEventListener("click", () => {
  renderCart();
  cartDialog.showModal();
});
cartClose.addEventListener("click", () => cartDialog.close());
cartDialog.addEventListener("click", (event) => {
  if (event.target === cartDialog) cartDialog.close();
});
checkoutButton.addEventListener("click", () => {
  openCheckout();
});

updateAccountState();
loadLiveCatalog();
