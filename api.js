(() => {
  const configuredUrl =
    new URLSearchParams(window.location.search).get("api") ||
    window.localStorage.getItem("dropshippingApiUrl") ||
    "https://www.paratara.com";

  window.dropshippingApi = {
    baseUrl: configuredUrl.replace(/\/$/, ""),

    getAccessToken() {
      return (
        window.localStorage.getItem("dropshippingAccess") ||
        window.sessionStorage.getItem("dropshippingAccess")
      );
    },

    getRefreshToken() {
      return (
        window.localStorage.getItem("dropshippingRefresh") ||
        window.sessionStorage.getItem("dropshippingRefresh")
      );
    },

    async request(path, options = {}) {
      const headers = new Headers(options.headers || {});
      const access = this.getAccessToken();

      if (access) headers.set("Authorization", `Bearer ${access}`);
      if (options.body && !(options.body instanceof FormData)) {
        headers.set("Content-Type", "application/json");
      }

      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 20000);
      let response;
      try {
        response = await fetch(`${this.baseUrl}${path}`, {
          ...options,
          headers,
          signal: controller.signal,
        });
      } catch (error) {
        if (error.name === "AbortError") {
          throw new Error("The API request timed out. Please try again.");
        }
        throw new Error(
          `Unable to reach ${this.baseUrl}. Check the API URL, CORS configuration, and network connection.`,
        );
      } finally {
        window.clearTimeout(timeout);
      }

      if (response.status === 401 && path !== "/api/dropshipping/auth/token/refresh/") {
        const refresh = this.getRefreshToken();
        if (refresh) {
          try {
            const refreshController = new AbortController();
            const refreshTimeout = window.setTimeout(
              () => refreshController.abort(),
              20000,
            );
            let refreshResponse;
            try {
              refreshResponse = await fetch(
                `${this.baseUrl}/api/dropshipping/auth/token/refresh/`,
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ refresh }),
                  signal: refreshController.signal,
                },
              );
            } finally {
              window.clearTimeout(refreshTimeout);
            }
            const refreshed = await refreshResponse.json();
            if (!refreshResponse.ok) throw new Error("Refresh failed");

            window.localStorage.setItem("dropshippingAccess", refreshed.access);
            window.sessionStorage.setItem("dropshippingAccess", refreshed.access);
            headers.set("Authorization", `Bearer ${refreshed.access}`);
            response = await fetch(`${this.baseUrl}${path}`, {
              ...options,
              headers,
            });
          } catch {
            this.clearSession();
          }
        }
      }

      if (response.status === 204) return null;

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(
          data.detail ||
            Object.values(data).flat().find((value) => typeof value === "string") ||
            "The dropshipping API request failed.",
        );
        error.status = response.status;
        error.data = data;
        throw error;
      }
      return data;
    },

    signup(payload) {
      return this.request("/api/dropshipping/auth/signup/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    signin(payload) {
      return this.request("/api/dropshipping/auth/signin/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    me() {
      return this.request("/api/dropshipping/auth/me/");
    },

    refresh(refresh) {
      return this.request("/api/dropshipping/auth/token/refresh/", {
        method: "POST",
        body: JSON.stringify({ refresh }),
      });
    },

    products(page = 1) {
      return this.request(`/api/dropshipping/products/?page=${page}`);
    },

    product(id) {
      return this.request(`/api/dropshipping/products/${id}/`);
    },

    adminProducts(page = 1) {
      return this.request(`/api/dropshipping/admin/products/?page=${page}`);
    },

    adminProduct(id) {
      return this.request(`/api/dropshipping/admin/products/${id}/`);
    },

    createProduct(payload) {
      return this.request("/api/dropshipping/admin/products/", {
        method: "POST",
        body: payload instanceof FormData ? payload : JSON.stringify(payload),
      });
    },

    updateProduct(id, payload, method = "PATCH") {
      return this.request(`/api/dropshipping/admin/products/${id}/`, {
        method,
        body: payload instanceof FormData ? payload : JSON.stringify(payload),
      });
    },

    deleteProduct(id) {
      return this.request(`/api/dropshipping/admin/products/${id}/`, {
        method: "DELETE",
      });
    },

    addresses() {
      return this.request("/api/dropshipping/addresses/");
    },

    createAddress(payload) {
      return this.request("/api/dropshipping/addresses/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    checkout(items, addressId, idempotencyKey) {
      return this.request("/api/dropshipping/checkout/", {
        method: "POST",
        body: JSON.stringify({
          address_id: addressId,
          items,
          idempotency_key: idempotencyKey,
        }),
      });
    },

    createPaymentIntent(orderId, provider = "provider", currency = "PHP") {
      const requestId =
        typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      return this.request("/api/dropshipping/payments/intents/", {
        method: "POST",
        body: JSON.stringify({
          order_id: orderId,
          provider,
          currency,
          idempotency_key: `payment-${orderId}-${requestId}`,
        }),
      });
    },

    confirmPayment(paymentId) {
      return this.request(`/api/dropshipping/payments/${paymentId}/confirm/`, {
        method: "POST",
      });
    },

    saveSession(auth) {
      window.localStorage.setItem("dropshippingAccess", auth.access);
      window.localStorage.setItem("dropshippingRefresh", auth.refresh);
      window.localStorage.setItem("dropshippingUser", JSON.stringify(auth.user));
      window.sessionStorage.setItem("dropshippingAccess", auth.access);
      window.sessionStorage.setItem("dropshippingRefresh", auth.refresh);
      window.sessionStorage.setItem("dropshippingUser", JSON.stringify(auth.user));
    },

    clearSession() {
      ["dropshippingAccess", "dropshippingRefresh", "dropshippingUser"].forEach((key) =>
        window.localStorage.removeItem(key),
      );
      ["dropshippingAccess", "dropshippingRefresh", "dropshippingUser"].forEach((key) =>
        window.sessionStorage.removeItem(key),
      );
    },
  };
})();
