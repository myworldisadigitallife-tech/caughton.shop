const bagCount = document.querySelector("#bag-count");
const toast = document.querySelector(".toast");
const bagButton = document.querySelector(".bag-button");
const cartDialog = document.querySelector(".cart-dialog");
const cartClose = document.querySelector(".cart-close");
const cartItems = document.querySelector(".cart-items");
const cartTotal = document.querySelector("#cart-total");
const checkoutButton = document.querySelector(".checkout-button");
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
let authMode = "signin";
const cart = new Map();
let toastTimer;
let editingProductId = null;

function getStoredUser() {
  const storedUser = window.localStorage.getItem("dropshippingUser");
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
        cart.set(name, { price: Number(item.price), quantity: item.quantity });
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

async function loadAdminProducts() {
  try {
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

  const image = product.image_url
    ? Object.assign(document.createElement("img"), {
        src: product.image_url,
        alt: product.name,
      })
    : Object.assign(document.createElement("div"), {
        className: "admin-product-placeholder",
        textContent: "No image",
      });

  const details = document.createElement("div");
  details.innerHTML = "<h3></h3><p></p>";
  details.querySelector("h3").textContent = product.name;
  details.querySelector("p").textContent =
    `$${getProductPrice(product).toFixed(2)} • Stock: ${product.stock_quantity ?? product.stock ?? 0} • ${product.is_active ? "Active" : "Inactive"} • Uploaded by ${product.uploaded_by_name || "Unknown"} (${product.uploaded_ip || "IP unavailable"})`;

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
  editingProductId = product?.id || null;
  productForm.reset();
  const currentUser = getStoredUser();
  productForm.elements.uploaded_by.value = currentUser?.username || "";
  productDialogTitle.textContent = product ? "Edit item" : "Add item";
  productFormSubmit.textContent = product ? "Save changes" : "Add item";
  productFormError.textContent = "";
  if (product) {
    productForm.elements.name.value = product.name;
    productForm.elements.description.value = product.description;
    productForm.elements.original_price.value = product.original_price;
    productForm.elements.discounted_price.value = product.discounted_price || "";
    productForm.elements.selling_price.value = product.selling_price;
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
    productForm.elements.is_active.checked = product.is_active;
    productForm.elements.uploaded_by.value = product.uploaded_by_name || currentUser?.username || "";
  }
  productForm.elements.image.value = "";
  productDialog.showModal();
}

adminAddButton.addEventListener("click", () => openProductForm());
headerAddItemButton.addEventListener("click", () => openProductForm());
productDialogClose.addEventListener("click", () => productDialog.close());
productDialog.addEventListener("click", (event) => {
  if (event.target === productDialog) productDialog.close();
});
productForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  productFormError.textContent = "";
  productFormSubmit.disabled = true;
  const formData = new FormData(productForm);
  formData.delete("uploaded_by");
  formData.delete("uploaded_ip");
  if (!formData.get("image")?.size) formData.delete("image");
  const uploadedImages = [...productForm.elements.uploaded_images.files];
  formData.delete("uploaded_images");
  uploadedImages.forEach((file) => formData.append("uploaded_images", file));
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

  if (product.image_url) {
    const photo = document.createElement("img");
    photo.src = product.image_url;
    photo.alt = product.name;
    photo.loading = "lazy";
    photo.className = "api-product-image";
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
  info.querySelector("strong").textContent = `$${getProductPrice(product).toFixed(2)}`;

  const button = document.createElement("button");
  button.className = "add-button";
  button.dataset.product = product.name;
  button.dataset.price = String(getProductPrice(product));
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
  cart.set(name, {
    price: Number.isFinite(price) ? price : 0,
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
    row.innerHTML = `<span>${name}<br><small>Qty ${item.quantity}</small></span><strong>$${(item.price * item.quantity).toFixed(2)}</strong><button aria-label="Remove ${name}">Remove</button>`;
    row.querySelector("button").addEventListener("click", () => {
      cart.delete(name);
      bagCount.textContent = [...cart.values()].reduce((sum, entry) => sum + entry.quantity, 0);
      saveCart();
      renderCart();
    });
    cartItems.append(row);
  });

  cartTotal.textContent = `$${total.toFixed(2)}`;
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
  toast.textContent = "Checkout is ready to connect to a payment provider.";
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2600);
});

updateAccountState();
loadLiveCatalog();
