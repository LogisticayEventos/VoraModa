// =====================================================
// VORA MODA · TIENDA, FIREBASE Y ADMINISTRACIÓN
// =====================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  deleteDoc,
  doc,
  updateDoc,
  runTransaction,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  setPersistence,
  browserLocalPersistence,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyBZug9OgnEdL5ZyMlHc6NX6j5xjUTYRdzQ",
  authDomain: "vora-moda.firebaseapp.com",
  projectId: "vora-moda",
  storageBucket: "vora-moda.firebasestorage.app",
  messagingSenderId: "795515235096",
  appId: "1:795515235096:web:ccee3ebe268c18a1418c6d",
  measurementId: "G-M3YZWCJ057"
};

const firebaseApp = initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp);
const auth = getAuth(firebaseApp);

setPersistence(auth, browserLocalPersistence).catch((error) => {
  console.warn("No fue posible mantener la sesión del administrador.", error);
});

// =====================================================
// CONFIGURACIÓN Y ESTADO
// =====================================================

const WHATSAPP_NUMBER = "573160673379";
const CART_STORAGE_KEY = "voraModaCartV2";
const MAX_PRODUCT_IMAGES = 4;
const MAX_IMAGE_FILE_BYTES = 12 * 1024 * 1024;
// Firestore cuenta el texto Base64 completo dentro del límite del documento.
const MAX_TOTAL_IMAGE_BYTES = 760 * 1024;
const TARGET_IMAGE_BYTES = 175 * 1024;
const PLACEHOLDER_IMAGE =
  "data:image/svg+xml;charset=UTF-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='750' viewBox='0 0 600 750'%3E%3Crect width='600' height='750' fill='%23f1f1f2'/%3E%3Cpath d='M225 330h150v110H225z' fill='none' stroke='%23c3c3c6' stroke-width='10'/%3E%3Ccircle cx='270' cy='365' r='18' fill='%23c3c3c6'/%3E%3Cpath d='m240 420 55-55 35 35 25-25 35 45' fill='none' stroke='%23c3c3c6' stroke-width='10'/%3E%3Ctext x='300' y='485' text-anchor='middle' fill='%23808084' font-family='Arial' font-size='24'%3EVORA MODA%3C/text%3E%3C/svg%3E";

const $ = (selector, context = document) => context.querySelector(selector);
const $$ = (selector, context = document) => [
  ...context.querySelectorAll(selector),
];

const elements = {
  loader: $("#loader"),
  inicio: $("#inicio"),
  catalogo: $("#catalogo"),
  catalogTitle: $("#catalogMainTitle"),
  productsGrid: $("#productsGrid"),
  catalogStatus: $("#catalogStatus"),
  productsCount: $("#productsCount"),
  catalogSearch: $("#catalogSearch"),
  clearSearchBtn: $("#clearSearchBtn"),
  catalogSort: $("#catalogSort"),
  logoBtn: $("#logoBtn"),
  menuBtn: $("#menuBtn"),
  mobileMenu: $("#mobileMenu"),
  drawerBackdrop: $("#drawerBackdrop"),
  cartBtn: $("#cartBtn"),
  cartSidebar: $("#cartSidebar"),
  closeCart: $("#closeCart"),
  cartItems: $("#cartItems"),
  cartTotal: $("#cartTotal"),
  cartCount: $("#cartCount"),
  checkoutBtn: $("#checkoutBtn"),
  adminBtn: $("#adminBtn"),
  adminModal: $("#adminModal"),
  adminLoginView: $("#adminLoginView"),
  adminAppView: $("#adminAppView"),
  adminEmail: $("#adminEmail"),
  adminPassword: $("#adminPassword"),
  loginSubmitBtn: $("#loginSubmitBtn"),
  loginError: $("#loginError"),
  closeLoginBtn: $("#closeLoginBtn"),
  closeAdmin: $("#closeAdmin"),
  logoutBtn: $("#logoutBtn"),
  togglePasswordBtn: $("#togglePasswordBtn"),
  productForm: $("#productForm"),
  currentProductImages: $("#currentProductImages"),
  cancelProductEditBtn: $("#cancelProductEditBtn"),
  imageViewer: $("#imageViewer"),
  viewerImage: $("#viewerImage"),
  viewerCounter: $("#viewerCounter"),
  closeImageViewer: $("#closeImageViewer"),
  prevImageBtn: $("#prevImageBtn"),
  nextImageBtn: $("#nextImageBtn"),
  toastRegion: $("#toastRegion"),
};

let products = [];
let cart = loadStoredCart();
let currentCatalogGender = "mujer";
let catalogSearchTerm = "";
let catalogSortMode = "featured";
let currentAdminUser = null;
let editingProductId = null;
let editingProductImages = [];
let logoTapCount = 0;
let logoTapTimer = null;
let adminVisibilityTimer = null;
let viewerImages = [];
let viewerIndex = 0;
let viewerTouchStartX = 0;
const stockUpdatesInProgress = new Set();

// =====================================================
// UTILIDADES
// =====================================================

function formatCOP(value) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function escapeHTML(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function normalizeText(value = "") {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function safeImageSrc(value) {
  if (typeof value !== "string") return PLACEHOLDER_IMAGE;

  const source = value.trim();
  const isSafeDataImage = /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(
    source,
  );
  const isHttpsImage = /^https:\/\//i.test(source);

  return isSafeDataImage || isHttpsImage ? source : PLACEHOLDER_IMAGE;
}

function getProductImages(product) {
  const candidates = [
    product.image,
    ...(Array.isArray(product.images) ? product.images : []),
  ];

  const safeImages = [...new Set(candidates)]
    .filter(Boolean)
    .slice(0, MAX_PRODUCT_IMAGES)
    .map(safeImageSrc);

  return safeImages.length ? safeImages : [PLACEHOLDER_IMAGE];
}

function getStoredProductImages(product) {
  const candidates = [
    product.image,
    ...(Array.isArray(product.images) ? product.images : []),
  ];

  return [...new Set(candidates)]
    .filter(Boolean)
    .map(safeImageSrc)
    .filter((image) => image !== PLACEHOLDER_IMAGE)
    .slice(0, MAX_PRODUCT_IMAGES);
}

function getProductStock(product) {
  if (
    product.stock === undefined ||
    product.stock === null ||
    product.stock === ""
  ) {
    return Number.POSITIVE_INFINITY;
  }

  const parsed = Number(product.stock);
  return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : 0;
}

function showToast(message, type = "success") {
  const toast = document.createElement("div");
  const icon =
    type === "error"
      ? "fa-circle-exclamation"
      : type === "warning"
        ? "fa-triangle-exclamation"
        : "fa-circle-check";

  toast.className = `toast ${type}`;
  toast.innerHTML = `<i class="fa-solid ${icon}" aria-hidden="true"></i><span>${escapeHTML(message)}</span>`;
  elements.toastRegion.appendChild(toast);

  window.setTimeout(() => toast.remove(), 3400);
}

function setButtonLoading(button, loading, loadingLabel, defaultHTML) {
  button.disabled = loading;
  button.innerHTML = loading
    ? `<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> ${escapeHTML(loadingLabel)}`
    : defaultHTML;
}

function hideLoader() {
  elements.loader.classList.add("is-hidden");
}

function setBodyLock() {
  const shouldLock =
    elements.cartSidebar.classList.contains("active") ||
    elements.adminModal.classList.contains("active") ||
    elements.imageViewer.classList.contains("active");

  document.body.classList.toggle("no-scroll", shouldLock);
}

function attachImageFallbacks(context = document) {
  $$("img[data-safe-image]", context).forEach((image) => {
    image.addEventListener(
      "error",
      () => {
        if (image.src !== PLACEHOLDER_IMAGE) image.src = PLACEHOLDER_IMAGE;
      },
      { once: true },
    );
  });
}

function friendlyAuthError(error) {
  const code = error?.code || "";

  if (
    code.includes("invalid-credential") ||
    code.includes("wrong-password") ||
    code.includes("user-not-found")
  ) {
    return "El correo o la contraseña no son correctos.";
  }
  if (code.includes("too-many-requests")) {
    return "Se hicieron demasiados intentos. Espera unos minutos y vuelve a intentar.";
  }
  if (code.includes("network-request-failed")) {
    return "No hay conexión. Revisa internet e intenta nuevamente.";
  }

  return "No fue posible iniciar sesión. Intenta nuevamente.";
}

// =====================================================
// NAVEGACIÓN, MENÚ Y CAPAS
// =====================================================

function showSection(section, gender = null) {
  const showingCatalog = section === "catalogo";

  elements.inicio.hidden = showingCatalog;
  elements.catalogo.hidden = !showingCatalog;

  if (showingCatalog) {
    if (gender === "mujer" || gender === "hombre")
      currentCatalogGender = gender;

    const feminine = currentCatalogGender === "mujer";
    elements.catalogTitle.textContent = feminine
      ? "Catálogo Mujer"
      : "Catálogo Hombre";
    elements.catalogo.style.backgroundImage = feminine
      ? "url('fondo-catalogo-mujer.jpg')"
      : "url('fondo-catalogo-hombre.jpg')";
    elements.catalogo.classList.toggle("theme-feminine", feminine);

    $$("[data-gender-filter]").forEach((button) => {
      button.classList.toggle(
        "active",
        button.dataset.genderFilter === currentCatalogGender,
      );
    });

    renderProducts();
  }

  closeMobileMenu();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function openMobileMenu() {
  elements.mobileMenu.classList.add("active");
  elements.mobileMenu.setAttribute("aria-hidden", "false");
  elements.mobileMenu.inert = false;
  elements.menuBtn.classList.add("active");
  elements.menuBtn.setAttribute("aria-expanded", "true");
  elements.menuBtn.setAttribute("aria-label", "Cerrar menú");
  syncBackdrop();
}

function closeMobileMenu() {
  elements.mobileMenu.classList.remove("active");
  elements.mobileMenu.setAttribute("aria-hidden", "true");
  elements.mobileMenu.inert = true;
  elements.menuBtn.classList.remove("active");
  elements.menuBtn.setAttribute("aria-expanded", "false");
  elements.menuBtn.setAttribute("aria-label", "Abrir menú");
  syncBackdrop();
}

function openCart() {
  closeMobileMenu();
  elements.cartSidebar.classList.add("active");
  elements.cartSidebar.setAttribute("aria-hidden", "false");
  elements.cartSidebar.inert = false;
  syncBackdrop();
  setBodyLock();
  window.setTimeout(() => elements.closeCart.focus(), 100);
}

function closeCartPanel() {
  elements.cartSidebar.classList.remove("active");
  elements.cartSidebar.setAttribute("aria-hidden", "true");
  elements.cartSidebar.inert = true;
  syncBackdrop();
  setBodyLock();
}

function syncBackdrop() {
  const active =
    elements.mobileMenu.classList.contains("active") ||
    elements.cartSidebar.classList.contains("active");
  elements.drawerBackdrop.classList.toggle("active", active);
}

function revealAdminButton(openImmediately = false) {
  window.clearTimeout(adminVisibilityTimer);
  elements.adminBtn.classList.add("visible");

  if (openImmediately) openAdmin();

  if (!currentAdminUser) {
    adminVisibilityTimer = window.setTimeout(() => {
      elements.adminBtn.classList.remove("visible");
    }, 10000);
  }
}

function registerLogoTap() {
  showSection("inicio");
  logoTapCount += 1;
  window.clearTimeout(logoTapTimer);

  if (logoTapCount >= 5) {
    logoTapCount = 0;
    revealAdminButton();
    showToast("Acceso de administración disponible por 10 segundos.");
    return;
  }

  logoTapTimer = window.setTimeout(() => {
    logoTapCount = 0;
  }, 2200);
}

// =====================================================
// CARRITO
// =====================================================

function loadStoredCart() {
  try {
    const stored = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "[]");
    if (!Array.isArray(stored)) return [];

    return stored
      .filter((item) => item && typeof item.id === "string")
      .map((item) => ({
        id: item.id,
        name: String(item.name || "Producto"),
        code: String(item.code || "N/A"),
        size: String(item.size || "N/A"),
        color: String(item.color || "N/A"),
        price: Number(item.price) || 0,
        image: safeImageSrc(item.image),
        quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
      }));
  } catch {
    return [];
  }
}

function saveCart() {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  } catch (error) {
    console.warn(
      "No fue posible guardar el carrito en este dispositivo.",
      error,
    );
  }
}

function reconcileCartWithProducts() {
  if (!products.length || !cart.length) {
    updateCart();
    return;
  }

  cart = cart.flatMap((item) => {
    const product = products.find((candidate) => candidate.id === item.id);
    if (!product) return [];

    const stock = getProductStock(product);
    if (stock === 0) return [];

    return [
      {
        ...item,
        name: String(product.name || item.name),
        code: String(product.code || item.code),
        size: String(product.size || item.size),
        color: String(product.color || item.color),
        price: Number(product.price) || 0,
        image: getProductImages(product)[0],
        quantity: Number.isFinite(stock)
          ? Math.min(item.quantity, stock)
          : item.quantity,
      },
    ];
  });

  saveCart();
  updateCart();
}

function updateCart() {
  const totalUnits = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalValue = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );

  elements.cartCount.textContent = totalUnits > 99 ? "99+" : String(totalUnits);
  elements.cartTotal.textContent = formatCOP(totalValue);
  elements.cartBtn.setAttribute(
    "aria-label",
    `Abrir carrito, ${totalUnits} ${totalUnits === 1 ? "producto" : "productos"}`,
  );
  elements.checkoutBtn.disabled = cart.length === 0;

  if (!cart.length) {
    elements.cartItems.innerHTML = `
            <div class="cart-empty">
                <i class="fa-solid fa-bag-shopping" aria-hidden="true"></i>
                <h3>Tu carrito está vacío</h3>
                <p>Agrega las prendas que te gusten y finaliza el pedido por WhatsApp.</p>
            </div>
        `;
    return;
  }

  elements.cartItems.innerHTML = cart
    .map(
      (item) => `
        <article class="cart-item-modern" data-cart-id="${escapeHTML(item.id)}">
            <img class="cart-item-image" src="${safeImageSrc(item.image)}" alt="${escapeHTML(item.name)}" loading="lazy" decoding="async" data-safe-image>
            <div class="cart-info">
                <strong>${escapeHTML(item.name)}</strong>
                <span class="cart-detail">Cód. ${escapeHTML(item.code)} · ${escapeHTML(item.size)} · ${escapeHTML(item.color)}</span>
                <span class="cart-price">${formatCOP(item.price * item.quantity)}</span>
                <div class="cart-quantity" aria-label="Cantidad de ${escapeHTML(item.name)}">
                    <button type="button" data-cart-action="decrease" aria-label="Disminuir cantidad">−</button>
                    <span>${item.quantity}</span>
                    <button type="button" data-cart-action="increase" aria-label="Aumentar cantidad">+</button>
                </div>
            </div>
            <button class="cart-btn-del" type="button" data-cart-action="remove" aria-label="Quitar ${escapeHTML(item.name)} del carrito">
                <i class="fa-solid fa-trash" aria-hidden="true"></i>
            </button>
        </article>
    `,
    )
    .join("");

  attachImageFallbacks(elements.cartItems);
}

function addToCart(productId) {
  const product = products.find((item) => item.id === productId);
  if (!product) return;

  const stock = getProductStock(product);
  if (stock === 0) {
    showToast("Esta prenda está agotada por el momento.", "warning");
    return;
  }

  const existing = cart.find((item) => item.id === productId);
  if (existing) {
    if (Number.isFinite(stock) && existing.quantity >= stock) {
      showToast("Ya agregaste todas las unidades disponibles.", "warning");
      return;
    }
    existing.quantity += 1;
  } else {
    cart.push({
      id: product.id,
      name: String(product.name || "Producto"),
      code: String(product.code || "N/A"),
      size: String(product.size || "N/A"),
      color: String(product.color || "N/A"),
      price: Number(product.price) || 0,
      image: getProductImages(product)[0],
      quantity: 1,
    });
  }

  saveCart();
  updateCart();
  showToast("Producto agregado al carrito.");
}

function changeCartQuantity(productId, change) {
  const item = cart.find((candidate) => candidate.id === productId);
  if (!item) return;

  const product = products.find((candidate) => candidate.id === productId);
  const stock = product ? getProductStock(product) : Number.POSITIVE_INFINITY;
  const nextQuantity = item.quantity + change;

  if (nextQuantity <= 0) {
    cart = cart.filter((candidate) => candidate.id !== productId);
  } else if (Number.isFinite(stock) && nextQuantity > stock) {
    showToast("No hay más unidades disponibles de esta prenda.", "warning");
    return;
  } else {
    item.quantity = nextQuantity;
  }

  saveCart();
  updateCart();
}

function removeCartItem(productId) {
  cart = cart.filter((item) => item.id !== productId);
  saveCart();
  updateCart();
  showToast("Producto retirado del carrito.", "warning");
}

function checkoutByWhatsApp() {
  if (!cart.length) return;

  const lines = ["Hola Vora Moda, deseo comprar:", ""];
  let totalValue = 0;

  cart.forEach((item) => {
    const subtotal = item.price * item.quantity;
    totalValue += subtotal;
    lines.push(`• ${item.quantity} × ${item.name}`);
    lines.push(
      `  Código: ${item.code} | Talla: ${item.size} | Color: ${item.color}`,
    );
    lines.push(`  Subtotal: ${formatCOP(subtotal)}`);
    lines.push("");
  });

  lines.push("──────────────");
  lines.push(`Total de productos: ${formatCOP(totalValue)}`);
  lines.push("");
  lines.push("¿Me confirman disponibilidad y valor del domicilio, por favor?");

  const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

// =====================================================
// CATÁLOGO Y FIRESTORE
// =====================================================

function showCatalogSkeletons() {
  elements.catalogStatus.innerHTML = "";
  elements.productsGrid.innerHTML = Array.from(
    { length: 3 },
    () => '<div class="skeleton-card" aria-hidden="true"></div>',
  ).join("");
}

async function loadProducts() {
  showCatalogSkeletons();

  try {
    const snapshot = await getDocs(collection(db, "products"));
    products = snapshot.docs.map((documentSnapshot) => ({
      id: documentSnapshot.id,
      ...documentSnapshot.data(),
    }));

    reconcileCartWithProducts();
    renderProducts();
    if (currentAdminUser) renderAdminViews();
  } catch (error) {
    console.error("Error al cargar productos:", error);
    products = [];
    elements.productsGrid.innerHTML = "";
    elements.catalogStatus.innerHTML = `
            <div class="error-state">
                <i class="fa-solid fa-wifi" aria-hidden="true"></i>
                <h3>No pudimos cargar el catálogo</h3>
                <p>Revisa tu conexión o los permisos de la tienda e intenta nuevamente.</p>
                <button class="retry-btn" type="button" data-retry-products>Reintentar</button>
            </div>
        `;
    elements.productsCount.textContent = "0 productos";
  } finally {
    hideLoader();
  }
}

function getVisibleProducts() {
  const search = normalizeText(catalogSearchTerm);
  const filtered = products.filter((product) => {
    const productGender = product.gender || "mujer";
    if (productGender !== currentCatalogGender) return false;
    if (!search) return true;

    const searchable = normalizeText(
      `${product.name || ""} ${product.code || ""} ${product.color || ""} ${product.size || ""}`,
    );
    return searchable.includes(search);
  });

  if (catalogSortMode === "price-asc") {
    return filtered.sort(
      (a, b) => (Number(a.price) || 0) - (Number(b.price) || 0),
    );
  }
  if (catalogSortMode === "price-desc") {
    return filtered.sort(
      (a, b) => (Number(b.price) || 0) - (Number(a.price) || 0),
    );
  }
  if (catalogSortMode === "name") {
    return filtered.sort((a, b) =>
      String(a.name || "").localeCompare(String(b.name || ""), "es"),
    );
  }

  return filtered;
}

function renderProducts() {
  const visibleProducts = getVisibleProducts();
  elements.catalogStatus.innerHTML = "";
  elements.productsCount.textContent = `${visibleProducts.length} ${visibleProducts.length === 1 ? "producto" : "productos"}`;

  if (!visibleProducts.length) {
    elements.productsGrid.innerHTML = `
            <div class="empty-state">
                <i class="fa-solid fa-shirt" aria-hidden="true"></i>
                <h3>${catalogSearchTerm ? "No encontramos coincidencias" : "Próximamente nuevas prendas"}</h3>
                <p>${catalogSearchTerm ? "Prueba con otro nombre, código, talla o color." : "Estamos preparando novedades para este catálogo."}</p>
            </div>
        `;
    return;
  }

  elements.productsGrid.innerHTML = visibleProducts
    .map((product, productIndex) => {
      const images = getProductImages(product);
      const stock = getProductStock(product);
      const isOutOfStock = stock === 0;
      const isLowStock = Number.isFinite(stock) && stock > 0 && stock <= 3;
      const stockText = !Number.isFinite(stock)
        ? "Disponible"
        : isOutOfStock
          ? "Agotado"
          : isLowStock
            ? `Últimas ${stock}`
            : `${stock} disponibles`;
      const stockClass = isOutOfStock ? "out" : isLowStock ? "low" : "";

      const imagesHTML =
        images.length > 1
          ? `<div class="product-images-slider" aria-label="Galería de ${escapeHTML(product.name || "producto")}">
                ${images
                  .map(
                    (image, imageIndex) => `
                    <button class="image-open-btn" type="button" data-action="open-image" data-id="${escapeHTML(product.id)}" data-image-index="${imageIndex}" aria-label="Ampliar imagen ${imageIndex + 1} de ${images.length}">
                        <img src="${image}" alt="${escapeHTML(product.name || "Producto")} - imagen ${imageIndex + 1}" loading="lazy" decoding="async" data-safe-image>
                    </button>
                `,
                  )
                  .join("")}
            </div>`
          : `<button class="image-open-btn" type="button" data-action="open-image" data-id="${escapeHTML(product.id)}" data-image-index="0" aria-label="Ampliar imagen de ${escapeHTML(product.name || "producto")}">
                <img src="${images[0]}" class="product-image" alt="${escapeHTML(product.name || "Producto")}" loading="lazy" decoding="async" data-safe-image>
            </button>`;

      return `
            <article class="product-card" style="animation-delay:${Math.min(productIndex * 45, 180)}ms">
                <div class="img-container">
                    <span class="stock-badge ${stockClass}">${stockText}</span>
                    ${images.length > 1 ? `<span class="image-count"><i class="fa-regular fa-images" aria-hidden="true"></i>&nbsp; ${images.length}</span>` : ""}
                    ${imagesHTML}
                </div>
                <div class="product-info">
                    <div class="product-topline">
                        <div>
                            <h3 class="product-name">${escapeHTML(product.name || "Producto")}</h3>
                            <span class="product-code">Cód. ${escapeHTML(product.code || "N/A")}</span>
                        </div>
                        <div class="product-price">${formatCOP(product.price)}</div>
                    </div>
                    <div class="product-variants">
                        <span class="variant-pill">Talla ${escapeHTML(product.size || "N/A")}</span>
                        <span class="variant-pill">${escapeHTML(product.color || "N/A")}</span>
                    </div>
                    <button class="product-btn" type="button" data-action="add-to-cart" data-id="${escapeHTML(product.id)}" ${isOutOfStock ? "disabled" : ""}>
                        <i class="fa-solid fa-bag-shopping" aria-hidden="true"></i> ${isOutOfStock ? "Agotado" : "Agregar al carrito"}
                    </button>
                </div>
            </article>
        `;
    })
    .join("");

  attachImageFallbacks(elements.productsGrid);
}

async function addProduct(productData) {
  const documentReference = await addDoc(
    collection(db, "products"),
    productData,
  );
  products.unshift({ id: documentReference.id, ...productData });
  renderProducts();
  renderAdminViews();
}

async function updateProduct(productId, productData) {
  await updateDoc(doc(db, "products", productId), productData);
  const product = products.find((item) => item.id === productId);
  if (product) Object.assign(product, productData);
  reconcileCartWithProducts();
  renderProducts();
  renderAdminViews();
}

async function removeProduct(productId) {
  await deleteDoc(doc(db, "products", productId));
  products = products.filter((product) => product.id !== productId);
  cart = cart.filter((item) => item.id !== productId);
  saveCart();
  updateCart();
  renderProducts();
  renderAdminViews();
}

async function updateStock(productId, change) {
  if (stockUpdatesInProgress.has(productId)) return;
  stockUpdatesInProgress.add(productId);

  try {
    const productReference = doc(db, "products", productId);
    const newStock = await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(productReference);
      if (!snapshot.exists()) throw new Error("Producto no encontrado");

      const currentStock = Number(snapshot.data().stock) || 0;
      const nextStock = Math.max(0, currentStock + change);
      transaction.update(productReference, { stock: nextStock });
      return nextStock;
    });

    const product = products.find((item) => item.id === productId);
    if (product) product.stock = newStock;
    reconcileCartWithProducts();
    renderProducts();
    renderAdminViews();
  } catch (error) {
    console.error("Error al actualizar inventario:", error);
    showToast("No se pudo actualizar el inventario.", "error");
  } finally {
    stockUpdatesInProgress.delete(productId);
  }
}

// =====================================================
// OPTIMIZACIÓN DE IMÁGENES
// =====================================================

function dataUrlBytes(dataUrl) {
  // Los data URL generados son ASCII: cada carácter ocupa un byte en Firestore.
  return dataUrl.length;
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.readAsDataURL(file);
  });
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new Error("La imagen seleccionada no es válida."));
    image.src = source;
  });
}

async function optimizeImage(file) {
  if (!file.type.startsWith("image/"))
    throw new Error("Selecciona únicamente archivos de imagen.");
  if (file.size > MAX_IMAGE_FILE_BYTES)
    throw new Error(`La imagen ${file.name} supera el máximo de 12 MB.`);

  const source = await readFileAsDataURL(file);
  const image = await loadImage(source);
  const maxWidth = 720;
  const maxHeight = 960;
  const scale = Math.min(1, maxWidth / image.width, maxHeight / image.height);
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { alpha: false });

  canvas.width = width;
  canvas.height = height;
  context.fillStyle = "#f4f4f5";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);

  let quality = 0.78;
  let result = canvas.toDataURL("image/webp", quality);

  while (dataUrlBytes(result) > TARGET_IMAGE_BYTES && quality > 0.46) {
    quality -= 0.08;
    result = canvas.toDataURL("image/webp", quality);
  }

  return result;
}

async function optimizeSelectedImages(files) {
  if (!files.length) throw new Error("Selecciona al menos una imagen.");
  if (files.length > MAX_PRODUCT_IMAGES)
    throw new Error(
      `Puedes subir máximo ${MAX_PRODUCT_IMAGES} imágenes por producto.`,
    );

  const optimized = [];
  for (const file of files) optimized.push(await optimizeImage(file));

  const totalBytes = optimized.reduce(
    (sum, image) => sum + dataUrlBytes(image),
    0,
  );
  if (totalBytes > MAX_TOTAL_IMAGE_BYTES) {
    throw new Error(
      "Las imágenes todavía pesan demasiado. Usa fotos más pequeñas o selecciona menos imágenes.",
    );
  }

  return optimized;
}

function validateProductImages(images) {
  if (images.length > MAX_PRODUCT_IMAGES) {
    throw new Error(
      `Puedes guardar máximo ${MAX_PRODUCT_IMAGES} imágenes por producto.`,
    );
  }

  const totalBytes = images.reduce(
    (sum, image) => sum + dataUrlBytes(image),
    0,
  );
  if (totalBytes > MAX_TOTAL_IMAGE_BYTES) {
    throw new Error(
      "Las imágenes pesan demasiado. Elimina alguna o añade fotos más pequeñas.",
    );
  }
}

// =====================================================
// AUTENTICACIÓN Y ADMINISTRACIÓN
// =====================================================

function openAdmin() {
  closeMobileMenu();
  closeCartPanel();
  elements.adminModal.classList.add("active");
  elements.adminModal.setAttribute("aria-hidden", "false");
  elements.adminModal.inert = false;
  elements.adminLoginView.hidden = Boolean(currentAdminUser);
  elements.adminAppView.hidden = !currentAdminUser;
  setBodyLock();

  window.setTimeout(() => {
    if (currentAdminUser) elements.closeAdmin.focus();
    else elements.adminEmail.focus();
  }, 100);
}

function closeAdminModal() {
  elements.adminModal.classList.remove("active");
  elements.adminModal.setAttribute("aria-hidden", "true");
  elements.adminModal.inert = true;
  elements.loginError.hidden = true;
  elements.adminPassword.value = "";
  setBodyLock();
}

function switchTab(tabName) {
  $$(".tab-btn").forEach((button) => {
    const active = button.dataset.tab === tabName;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });

  $$(".tab-content").forEach((panel) => {
    const active = panel.id === `tab-${tabName}`;
    panel.classList.toggle("active", active);
    panel.hidden = !active;
  });
}

function renderEditingProductImages() {
  elements.currentProductImages.hidden = false;
  elements.currentProductImages.innerHTML = `
    <span class="current-product-images-title">Imágenes actuales</span>
    ${
      editingProductImages.length
        ? editingProductImages
            .map(
              (image, index) => `
                <div class="current-image-item">
                  <img src="${image}" alt="Imagen ${index + 1} del producto" data-safe-image>
                  <button type="button" data-admin-action="remove-product-image" data-image-index="${index}" aria-label="Quitar imagen ${index + 1}">
                    <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                  </button>
                </div>
              `,
            )
            .join("")
        : '<span class="current-images-empty">Este producto quedará sin imágenes actuales. Puedes seleccionar imágenes nuevas.</span>'
    }
  `;
  attachImageFallbacks(elements.currentProductImages);
}

function resetProductForm() {
  editingProductId = null;
  editingProductImages = [];
  elements.productForm.reset();
  $("#productStock").value = "1";
  $("#productImageFile").required = true;
  $("#productFormTitle").textContent = "Nuevo producto";
  elements.currentProductImages.hidden = true;
  elements.currentProductImages.innerHTML = "";
  elements.cancelProductEditBtn.hidden = true;
  elements.productForm.querySelector('button[type="submit"]').innerHTML =
    '<i class="fa-solid fa-cloud-arrow-up" aria-hidden="true"></i> Guardar producto';
}

function startProductEdit(productId) {
  const product = products.find((item) => item.id === productId);
  if (!product) return;

  editingProductId = productId;
  editingProductImages = getStoredProductImages(product);
  $("#productName").value = product.name || "";
  $("#productCode").value = product.code || "";
  $("#productPriceInput").value = Number(product.price) || 0;
  $("#productSize").value = product.size || "";
  $("#productColor").value = product.color || "";
  $("#productGender").value = product.gender || "mujer";
  $("#productStock").value = Number.isFinite(getProductStock(product))
    ? getProductStock(product)
    : 0;
  $("#productImageFile").value = "";
  $("#productImageFile").required = false;
  $("#productFormTitle").textContent = "Editar producto";
  elements.cancelProductEditBtn.hidden = false;
  elements.productForm.querySelector('button[type="submit"]').innerHTML =
    '<i class="fa-solid fa-pen" aria-hidden="true"></i> Guardar cambios';
  renderEditingProductImages();
  switchTab("productos");
  elements.productForm.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderAdminViews() {
  if (!currentAdminUser) return;

  const productsList = $("#adminProductsList");
  const inventoryList = $("#adminInventoryList");

  productsList.innerHTML =
    '<h3 class="admin-section-title">Productos publicados</h3>';
  inventoryList.innerHTML =
    '<h3 class="admin-section-title">Control de cantidades</h3>';

  let totalStock = 0;
  let inventoryValue = 0;

  if (!products.length) {
    productsList.innerHTML +=
      '<div class="admin-empty">Aún no hay productos registrados.</div>';
    inventoryList.innerHTML +=
      '<div class="admin-empty">No hay inventario para mostrar.</div>';
  } else {
    products.forEach((product) => {
      const stock = getProductStock(product);
      const finiteStock = Number.isFinite(stock) ? stock : 0;
      const image = getProductImages(product)[0];
      const name = escapeHTML(product.name || "Producto");
      const code = escapeHTML(product.code || "Sin código");
      const size = escapeHTML(product.size || "N/A");

      totalStock += finiteStock;
      inventoryValue += finiteStock * (Number(product.price) || 0);

      productsList.innerHTML += `
                <article class="admin-product-item">
                    <img src="${image}" class="admin-product-thumb" alt="" loading="lazy" data-safe-image>
                    <div class="admin-product-details">
                        <strong>${name}</strong>
                        <span>${code} · Talla ${size} · ${formatCOP(product.price)}</span>
                    </div>
                    <div class="admin-product-actions">
                        <button class="admin-edit-btn" type="button" data-admin-action="edit-product" data-id="${escapeHTML(product.id)}" aria-label="Editar ${name}">
                            <i class="fa-solid fa-pen" aria-hidden="true"></i>
                        </button>
                        <button class="admin-delete-btn" type="button" data-admin-action="delete-product" data-id="${escapeHTML(product.id)}" aria-label="Eliminar ${name}">
                            <i class="fa-solid fa-trash" aria-hidden="true"></i>
                        </button>
                    </div>
                </article>
            `;

      inventoryList.innerHTML += `
                <article class="admin-product-item inv-row">
                    <div class="admin-product-main">
                        <img src="${image}" class="admin-product-thumb" alt="" loading="lazy" data-safe-image>
                        <div class="admin-product-details">
                            <strong>${name}</strong>
                            <span>${code} · ${formatCOP(product.price)}</span>
                        </div>
                    </div>
                    <div class="inv-controls">
                        <span class="inv-label">Existencias</span>
                        <div class="inv-stepper">
                            <button class="inv-btn" type="button" data-stock-change="-1" data-id="${escapeHTML(product.id)}" aria-label="Restar una unidad">−</button>
                            <span class="inv-stock">${finiteStock}</span>
                            <button class="inv-btn" type="button" data-stock-change="1" data-id="${escapeHTML(product.id)}" aria-label="Sumar una unidad">+</button>
                        </div>
                    </div>
                </article>
            `;
    });
  }

  $("#invCount").textContent = String(totalStock);
  $("#invProfit").textContent = formatCOP(inventoryValue);

  attachImageFallbacks(elements.adminAppView);
}

// =====================================================
// VISOR DE IMÁGENES
// =====================================================

function openImageViewer(productId, imageIndex = 0) {
  const product = products.find((item) => item.id === productId);
  if (!product) return;

  viewerImages = getProductImages(product);
  viewerIndex = Math.max(
    0,
    Math.min(Number(imageIndex) || 0, viewerImages.length - 1),
  );
  elements.viewerImage.alt = product.name || "Producto Vora Moda";
  elements.imageViewer.classList.add("active");
  elements.imageViewer.setAttribute("aria-hidden", "false");
  elements.imageViewer.inert = false;
  updateImageViewer();
  setBodyLock();
  elements.closeImageViewer.focus();
}

function updateImageViewer() {
  elements.viewerImage.src = viewerImages[viewerIndex] || PLACEHOLDER_IMAGE;
  elements.viewerCounter.textContent = `${viewerIndex + 1} / ${viewerImages.length}`;
  const multiple = viewerImages.length > 1;
  elements.prevImageBtn.hidden = !multiple;
  elements.nextImageBtn.hidden = !multiple;
}

function changeViewerImage(change) {
  if (viewerImages.length < 2) return;
  viewerIndex =
    (viewerIndex + change + viewerImages.length) % viewerImages.length;
  updateImageViewer();
}

function closeImageViewer() {
  elements.imageViewer.classList.remove("active");
  elements.imageViewer.setAttribute("aria-hidden", "true");
  elements.imageViewer.inert = true;
  elements.viewerImage.src = PLACEHOLDER_IMAGE;
  viewerImages = [];
  setBodyLock();
}

// =====================================================
// EVENTOS DE FORMULARIOS
// =====================================================

elements.productForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentAdminUser) return;

  const productIdBeingEdited = editingProductId;
  const isEditing = Boolean(productIdBeingEdited);
  const submitButton = elements.productForm.querySelector(
    'button[type="submit"]',
  );
  const defaultHTML = isEditing
    ? '<i class="fa-solid fa-pen" aria-hidden="true"></i> Guardar cambios'
    : '<i class="fa-solid fa-cloud-arrow-up" aria-hidden="true"></i> Guardar producto';
  const code = $("#productCode").value.trim();

  if (
    products.some(
      (product) =>
        product.id !== productIdBeingEdited &&
        normalizeText(product.code) === normalizeText(code),
    )
  ) {
    showToast("Ya existe un producto con ese código.", "warning");
    $("#productCode").focus();
    return;
  }

  const files = [...$("#productImageFile").files];
  if (
    isEditing &&
    editingProductImages.length + files.length > MAX_PRODUCT_IMAGES
  ) {
    showToast(
      `Puedes guardar máximo ${MAX_PRODUCT_IMAGES} imágenes por producto.`,
      "warning",
    );
    return;
  }

  setButtonLoading(
    submitButton,
    true,
    files.length ? "Optimizando imágenes..." : "Guardando cambios...",
    defaultHTML,
  );

  let completed = false;

  try {
    const optimizedImages = files.length
      ? await optimizeSelectedImages(files)
      : [];
    const finalImages = isEditing
      ? [...editingProductImages, ...optimizedImages]
      : optimizedImages;

    if (!isEditing && !finalImages.length) {
      throw new Error("Selecciona al menos una imagen.");
    }
    validateProductImages(finalImages);
    setButtonLoading(submitButton, true, "Guardando producto...", defaultHTML);

    const productData = {
      name: $("#productName").value.trim(),
      code,
      price: Number($("#productPriceInput").value) || 0,
      size: $("#productSize").value.trim(),
      color: $("#productColor").value.trim(),
      gender: $("#productGender").value,
      stock: Math.max(0, Math.floor(Number($("#productStock").value) || 0)),
      image: finalImages[0] || "",
      images: finalImages.slice(1),
    };

    if (isEditing) {
      await updateProduct(productIdBeingEdited, {
        ...productData,
        updatedAt: new Date().toISOString(),
      });
      showToast("Producto actualizado correctamente.");
    } else {
      await addProduct({
        ...productData,
        createdAt: new Date().toISOString(),
      });
      showToast("Producto publicado correctamente.");
    }
    completed = true;
  } catch (error) {
    console.error("Error al guardar producto:", error);
    showToast(error.message || "No fue posible guardar el producto.", "error");
  } finally {
    if (completed) resetProductForm();
    else setButtonLoading(submitButton, false, "", defaultHTML);
  }
});

elements.adminLoginView.addEventListener("submit", async (event) => {
  event.preventDefault();
  const defaultHTML =
    '<i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Ingresar';

  elements.loginError.hidden = true;
  setButtonLoading(
    elements.loginSubmitBtn,
    true,
    "Verificando...",
    defaultHTML,
  );

  try {
    await signInWithEmailAndPassword(
      auth,
      elements.adminEmail.value.trim(),
      elements.adminPassword.value,
    );
    elements.adminPassword.value = "";
    showToast("Sesión de administración iniciada.");
  } catch (error) {
    elements.loginError.textContent = friendlyAuthError(error);
    elements.loginError.hidden = false;
  } finally {
    setButtonLoading(elements.loginSubmitBtn, false, "", defaultHTML);
  }
});

// =====================================================
// EVENTOS GENERALES
// =====================================================

document.addEventListener("click", (event) => {
  const sectionButton = event.target.closest("[data-section]");
  if (sectionButton)
    showSection(
      sectionButton.dataset.section,
      sectionButton.dataset.gender || null,
    );

  if (event.target.closest("[data-open-cart]")) openCart();
});

elements.logoBtn.addEventListener("click", registerLogoTap);
elements.menuBtn.addEventListener("click", () => {
  elements.mobileMenu.classList.contains("active")
    ? closeMobileMenu()
    : openMobileMenu();
});
elements.cartBtn.addEventListener("click", openCart);
elements.closeCart.addEventListener("click", closeCartPanel);
elements.drawerBackdrop.addEventListener("click", () => {
  closeMobileMenu();
  closeCartPanel();
});
elements.checkoutBtn.addEventListener("click", checkoutByWhatsApp);

elements.catalogSearch.addEventListener("input", () => {
  catalogSearchTerm = elements.catalogSearch.value;
  elements.clearSearchBtn.hidden = !catalogSearchTerm;
  renderProducts();
});

elements.clearSearchBtn.addEventListener("click", () => {
  elements.catalogSearch.value = "";
  catalogSearchTerm = "";
  elements.clearSearchBtn.hidden = true;
  renderProducts();
  elements.catalogSearch.focus();
});

elements.catalogSort.addEventListener("change", () => {
  catalogSortMode = elements.catalogSort.value;
  renderProducts();
});

$$("[data-gender-filter]").forEach((button) => {
  button.addEventListener("click", () =>
    showSection("catalogo", button.dataset.genderFilter),
  );
});

elements.productsGrid.addEventListener("click", (event) => {
  const action = event.target.closest("[data-action]");
  if (!action) return;

  if (action.dataset.action === "add-to-cart") addToCart(action.dataset.id);
  if (action.dataset.action === "open-image")
    openImageViewer(action.dataset.id, action.dataset.imageIndex);
});

elements.catalogStatus.addEventListener("click", (event) => {
  if (event.target.closest("[data-retry-products]")) loadProducts();
});

elements.cartItems.addEventListener("click", (event) => {
  const actionButton = event.target.closest("[data-cart-action]");
  if (!actionButton) return;

  const item = actionButton.closest("[data-cart-id]");
  const productId = item?.dataset.cartId;
  if (!productId) return;

  if (actionButton.dataset.cartAction === "increase")
    changeCartQuantity(productId, 1);
  if (actionButton.dataset.cartAction === "decrease")
    changeCartQuantity(productId, -1);
  if (actionButton.dataset.cartAction === "remove") removeCartItem(productId);
});

elements.adminBtn.addEventListener("click", openAdmin);
elements.closeLoginBtn.addEventListener("click", closeAdminModal);
elements.closeAdmin.addEventListener("click", closeAdminModal);
elements.adminModal.addEventListener("click", (event) => {
  if (event.target === elements.adminModal) closeAdminModal();
});

elements.logoutBtn.addEventListener("click", async () => {
  try {
    await signOut(auth);
    closeAdminModal();
    showToast("Sesión cerrada correctamente.");
  } catch (error) {
    console.error("Error al cerrar sesión:", error);
    showToast("No fue posible cerrar la sesión.", "error");
  }
});

elements.togglePasswordBtn.addEventListener("click", () => {
  const showing = elements.adminPassword.type === "text";
  elements.adminPassword.type = showing ? "password" : "text";
  elements.togglePasswordBtn.setAttribute(
    "aria-label",
    showing ? "Mostrar contraseña" : "Ocultar contraseña",
  );
  elements.togglePasswordBtn.innerHTML = `<i class="fa-solid ${showing ? "fa-eye" : "fa-eye-slash"}" aria-hidden="true"></i>`;
});

$$(".tab-btn").forEach((button) => {
  button.addEventListener("click", () => switchTab(button.dataset.tab));
});

elements.adminAppView.addEventListener("click", async (event) => {
  const stockButton = event.target.closest("[data-stock-change]");
  if (stockButton) {
    await updateStock(
      stockButton.dataset.id,
      Number(stockButton.dataset.stockChange),
    );
    return;
  }

  const actionButton = event.target.closest("[data-admin-action]");
  if (!actionButton) return;

  if (actionButton.dataset.adminAction === "remove-product-image") {
    const imageIndex = Number(actionButton.dataset.imageIndex);
    editingProductImages.splice(imageIndex, 1);
    renderEditingProductImages();
    return;
  }

  const id = actionButton.dataset.id;
  if (actionButton.dataset.adminAction === "edit-product") {
    startProductEdit(id);
    return;
  }

  if (actionButton.dataset.adminAction === "delete-product") {
    const product = products.find((item) => item.id === id);
    if (
      !window.confirm(
        `¿Eliminar permanentemente “${product?.name || "este producto"}”?`,
      )
    )
      return;

    try {
      await removeProduct(id);
      if (editingProductId === id) resetProductForm();
      showToast("Producto eliminado.", "warning");
    } catch (error) {
      console.error("Error al eliminar producto:", error);
      showToast("No fue posible eliminar el producto.", "error");
    }
  }
});

elements.cancelProductEditBtn.addEventListener("click", resetProductForm);

elements.closeImageViewer.addEventListener("click", closeImageViewer);
elements.prevImageBtn.addEventListener("click", () => changeViewerImage(-1));
elements.nextImageBtn.addEventListener("click", () => changeViewerImage(1));
elements.imageViewer.addEventListener("click", (event) => {
  if (event.target === elements.imageViewer) closeImageViewer();
});
elements.imageViewer.addEventListener(
  "touchstart",
  (event) => {
    viewerTouchStartX = event.changedTouches[0]?.clientX || 0;
  },
  { passive: true },
);
elements.imageViewer.addEventListener(
  "touchend",
  (event) => {
    const distance =
      (event.changedTouches[0]?.clientX || 0) - viewerTouchStartX;
    if (Math.abs(distance) > 45) changeViewerImage(distance > 0 ? -1 : 1);
  },
  { passive: true },
);

document.addEventListener("keydown", (event) => {
  if (event.ctrlKey && event.altKey && event.key.toLowerCase() === "a") {
    event.preventDefault();
    revealAdminButton(true);
    return;
  }

  if (event.key === "Escape") {
    if (elements.imageViewer.classList.contains("active")) closeImageViewer();
    else if (elements.adminModal.classList.contains("active"))
      closeAdminModal();
    else if (elements.cartSidebar.classList.contains("active"))
      closeCartPanel();
    else closeMobileMenu();
  }

  if (elements.imageViewer.classList.contains("active")) {
    if (event.key === "ArrowLeft") changeViewerImage(-1);
    if (event.key === "ArrowRight") changeViewerImage(1);
  }
});

window.addEventListener("online", () => showToast("Conexión restablecida."));

onAuthStateChanged(auth, (user) => {
  currentAdminUser = user;
  elements.adminLoginView.hidden = Boolean(user);
  elements.adminAppView.hidden = !user;

  if (user) {
    revealAdminButton();
    renderAdminViews();
  } else {
    elements.adminBtn.classList.remove("visible");
    resetProductForm();
  }
});

// Compatibilidad con enlaces o botones de versiones anteriores.
window.showSection = showSection;

// =====================================================
// INICIO
// =====================================================

updateCart();
showCatalogSkeletons();
loadProducts();
window.setTimeout(hideLoader, 4500);
