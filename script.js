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
let authMode = "signin";
const cart = new Map();
let toastTimer;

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
  updateAccountState();
  loadLiveCatalog();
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
  authSession.hidden = !user;
  authForm.hidden = Boolean(user);
  document.querySelector(".auth-tabs").hidden = Boolean(user);
  authUserName.textContent = user ? user.username : "";
  loadCart();
}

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
  info.querySelector("strong").textContent = `$${Number(product.price).toFixed(2)}`;

  const button = document.createElement("button");
  button.className = "add-button";
  button.dataset.product = product.name;
  button.dataset.price = product.price;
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
  cart.set(name, {
    price: Number(button.dataset.price),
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
    row.innerHTML = `<span>${name}<br><small>Qty ${item.quantity}</small></span><strong>$${item.price * item.quantity}</strong><button aria-label="Remove ${name}">Remove</button>`;
    row.querySelector("button").addEventListener("click", () => {
      cart.delete(name);
      bagCount.textContent = [...cart.values()].reduce((sum, entry) => sum + entry.quantity, 0);
      saveCart();
      renderCart();
    });
    cartItems.append(row);
  });

  cartTotal.textContent = `$${total}`;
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

renderCart();
