const db = window.db;
const customerAuth = window.auth;

let cart = [];
let orderListener = null;

const loginSection = document.getElementById("customerLogin");
const shoppingArea = document.getElementById("shoppingArea");
const productList = document.getElementById("productList");
const cartBox = document.getElementById("cartBox");

const authMessage = document.getElementById("authMessage");
const orderMessage = document.getElementById("orderMessage");

// AUTH STATE
customerAuth.onAuthStateChanged(user => {
    if (user) {
        loginSection.classList.add("hidden");
        shoppingArea.classList.remove("hidden");

        loadProducts();
        showCart();
        loadMyOrders();
        showPage("productsPage");
    } else {
        loginSection.classList.remove("hidden");
        shoppingArea.classList.add("hidden");

        cart = [];

        if (orderListener) {
            orderListener();
            orderListener = null;
        }
    }
});

// SIGNUP
document.getElementById("signupBtn").onclick = async () => {
    const email = document.getElementById("customerEmail").value.trim();
    const password = document.getElementById("customerPassword").value;

    authMessage.textContent = "Creating account...";

    try {
        await customerAuth.createUserWithEmailAndPassword(email, password);
        authMessage.textContent = "Account created successfully!";
    } catch (error) {
        authMessage.textContent = error.message;
    }
};

// LOGIN
document.getElementById("customerLoginBtn").onclick = async () => {
    const email = document.getElementById("customerEmail").value.trim();
    const password = document.getElementById("customerPassword").value;

    authMessage.textContent = "Logging in...";

    try {
        await customerAuth.signInWithEmailAndPassword(email, password);
        authMessage.textContent = "Login successful!";
    } catch (error) {
        authMessage.textContent = error.message;
    }
};

// LOGOUT
document.getElementById("customerLogoutBtn").onclick = async () => {
    await customerAuth.signOut();
};

// NAVIGATION
function showPage(pageId) {
    document.querySelectorAll(".page-section").forEach(section => {
        section.classList.add("hidden");
    });

    const page = document.getElementById(pageId);

    if (page) {
        page.classList.remove("hidden");
    }

    document.querySelectorAll(".nav-btn").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.page === pageId
        );
    });

    if (pageId === "cartPage") showCart();
    if (pageId === "checkoutPage") showCheckoutSummary();

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

document.querySelectorAll(".nav-btn").forEach(button => {
    button.onclick = () => {
        showPage(button.dataset.page);
    };
});

// LOAD PRODUCTS
let allProducts = [];

async function loadProducts() {
    productList.textContent = "Loading products...";

    try {
        const snapshot = await db.collection("products").get();

        allProducts = [];

        snapshot.forEach(doc => {
            allProducts.push({
                id: doc.id,
                ...doc.data()
            });
        });

        displayProducts(allProducts);

    } catch (error) {
        productList.textContent = error.message;
    }
}

// DISPLAY PRODUCTS
function displayProducts(products) {
    productList.innerHTML = "";

    if (products.length === 0) {
        productList.textContent = "No products found.";
        return;
    }

    products.forEach(product => {
        const card = document.createElement("div");
        card.className = "product-card";

        if (product.image) {
            const img = document.createElement("img");
            img.src = product.image;
            img.alt = product.name || "Product";
            img.loading = "lazy";
            card.appendChild(img);
        }

        const name = document.createElement("h3");
        name.textContent = product.name || "Product";

        const description = document.createElement("p");
        description.textContent = product.description || "";

        const price = document.createElement("p");
        price.className = "product-price";
        price.textContent = "Rs. " + (product.price || 0);

        const button = document.createElement("button");
        button.className = "cart-btn";
        button.textContent = "Add to Cart";

        button.onclick = () => {
            addToCart({
                id: product.id,
                name: product.name || "Product",
                price: Number(product.price)
            });
        };

        card.append(name, description, price, button);
        productList.appendChild(card);
    });
}

// PRODUCT SEARCH
document.getElementById("productSearch").addEventListener("input", event => {
    const search = event.target.value.toLowerCase().trim();

    const filtered = allProducts.filter(product =>
        (product.name || "").toLowerCase().includes(search) ||
        (product.description || "").toLowerCase().includes(search)
    );

    displayProducts(filtered);
});

// ADD TO CART
function addToCart(product) {
    const existing = cart.find(item => item.id === product.id);

    if (existing) {
        existing.quantity++;
    } else {
        cart.push({
            ...product,
            quantity: 1
        });
    }

    updateCartCount();
    showCart();

    alert(product.name + " added to cart!");
}

// UPDATE CART COUNT
function updateCartCount() {
    const count = cart.reduce(
        (sum, item) => sum + item.quantity,
        0
    );

    document.getElementById("cartCount").textContent = count;
    document.getElementById("mobileCartCount").textContent = count;
}

// SHOW CART
function showCart() {
    cartBox.innerHTML = "";

    if (cart.length === 0) {
        const empty = document.createElement("p");
        empty.textContent = "Your cart is empty. Start shopping!";
        cartBox.appendChild(empty);
        updateCartCount();
        return;
    }

    let total = 0;

    cart.forEach(item => {
        total += item.price * item.quantity;

        const row = document.createElement("div");
        row.className = "cart-item";

        const details = document.createElement("div");

        const name = document.createElement("h3");
        name.textContent = item.name;

        const price = document.createElement("p");
        price.textContent = "Rs. " + item.price + " each";

        const subtotal = document.createElement("strong");
        subtotal.textContent =
            "Subtotal: Rs. " + item.price * item.quantity;

        details.append(name, price, subtotal);

        const controls = document.createElement("div");
        controls.className = "quantity-controls";

        const minus = document.createElement("button");
        minus.textContent = "−";

        minus.onclick = () => {
            item.quantity--;

            if (item.quantity <= 0) {
                cart = cart.filter(p => p.id !== item.id);
            }

            showCart();
        };

        const quantity = document.createElement("strong");
        quantity.textContent = item.quantity;

        const plus = document.createElement("button");
        plus.textContent = "+";

        plus.onclick = () => {
            item.quantity++;
            showCart();
        };

        const remove = document.createElement("button");
        remove.textContent = "Remove";
        remove.className = "remove-btn";

        remove.onclick = () => {
            cart = cart.filter(p => p.id !== item.id);
            showCart();
        };

        controls.append(minus, quantity, plus, remove);

        row.append(details, controls);
        cartBox.appendChild(row);
    });

    const totalText = document.createElement("div");
    totalText.className = "cart-total";
    totalText.textContent = "Total: Rs. " + total;

    const checkoutButton = document.createElement("button");
    checkoutButton.className = "primary-btn";
    checkoutButton.textContent = "Proceed to Checkout";

    checkoutButton.onclick = () => {
        showPage("checkoutPage");
    };

    cartBox.append(totalText, checkoutButton);

    updateCartCount();
}

// CHECKOUT SUMMARY
function showCheckoutSummary() {
    const summary = document.getElementById("checkoutSummary");

    summary.innerHTML = "";

    if (cart.length === 0) {
        summary.textContent = "Your cart is empty.";
        document.getElementById("placeOrderBtn").disabled = true;
        return;
    }

    document.getElementById("placeOrderBtn").disabled = false;

    const heading = document.createElement("h3");
    heading.textContent = "Your Order Summary";

    summary.appendChild(heading);

    let total = 0;

    cart.forEach(item => {
        total += item.price * item.quantity;

        const row = document.createElement("p");

        row.textContent =
            item.name + " × " + item.quantity +
            " = Rs. " + item.price * item.quantity;

        summary.appendChild(row);
    });

    const grandTotal = document.createElement("h2");
    grandTotal.textContent = "Total: Rs. " + total;

    summary.appendChild(grandTotal);
}

// PLACE ORDER
document.getElementById("placeOrderBtn").onclick = async () => {
    const user = customerAuth.currentUser;

    const name = document.getElementById("customerName").value.trim();
    const phone = document.getElementById("customerPhone").value.trim();
    const address = document.getElementById("customerAddress").value.trim();

    const button = document.getElementById("placeOrderBtn");

    if (!user) {
        orderMessage.textContent = "Please login first.";
        return;
    }

    if (cart.length === 0) {
        orderMessage.textContent = "Your cart is empty!";
        return;
    }

    if (!name || !phone || !address) {
        orderMessage.textContent = "Please fill all delivery details.";
        return;
    }

    button.disabled = true;
    button.textContent = "Placing Order...";

    try {
        const total = cart.reduce(
            (sum, item) => sum + item.price * item.quantity,
            0
        );

        const items = cart.map(item => ({
            productId: item.id,
            name: item.name,
            price: item.price,
            quantity: item.quantity
        }));

        const orderRef = await db.collection("orders").add({
            uid: user.uid,
            customerName: name,
            customerPhone: phone,
            customerAddress: address,
            items: items,
            total: total,
            status: "New Order",
            payment: "Cash on Delivery",
            riderSharing: false,
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        orderMessage.textContent =
            "Order placed successfully! Order ID: " + orderRef.id;

        cart = [];
        showCart();
        updateCartCount();

        document.getElementById("customerName").value = "";
        document.getElementById("customerPhone").value = "";
        document.getElementById("customerAddress").value = "";

        showCheckoutSummary();

        setTimeout(() => {
            showPage("ordersPage");
        }, 1800);

    } catch (error) {
        orderMessage.textContent = "Order Error: " + error.message;
    } finally {
        button.disabled = false;
        button.textContent = "Confirm Order";
    }
};

// LOAD MY ORDERS
function loadMyOrders() {
    const user = customerAuth.currentUser;

    if (!user) return;

    if (orderListener) {
        orderListener();
    }

    const ordersBox = document.getElementById("myOrders");

    ordersBox.textContent = "Loading your orders...";

    orderListener = db.collection("orders")
        .where("uid", "==", user.uid)
        .onSnapshot(snapshot => {

            ordersBox.innerHTML = "";

            if (snapshot.empty) {
                ordersBox.textContent = "You have no orders yet.";
                return;
            }

            snapshot.forEach(doc => {
                const order = doc.data();

                const card = document.createElement("div");
                card.className = "order-card";

                const title = document.createElement("h3");
                title.textContent = "Order #" + doc.id;

                const status = document.createElement("p");
                status.textContent =
                    "Status: " + (order.status || "New Order");

                const total = document.createElement("p");
                total.textContent = "Total: Rs. " + order.total;

                const payment = document.createElement("p");
                payment.textContent =
                    "Payment: " + (order.payment || "Cash on Delivery");

                const date = document.createElement("p");

                if (order.createdAt && order.createdAt.toDate) {
                    date.textContent =
                        "Date: " + order.createdAt.toDate().toLocaleString();
                } else {
                    date.textContent = "Date: Processing...";
                }

                const itemsHeading = document.createElement("h4");
                itemsHeading.textContent = "Ordered Items";

                card.append(
                    title,
                    status,
                    total,
                    payment,
                    date,
                    itemsHeading
                );

                (order.items || []).forEach(item => {
                    const product = document.createElement("p");

                    product.textContent =
                        item.name + " × " + item.quantity;

                    card.appendChild(product);
                });

                ordersBox.appendChild(card);
            });

        }, error => {
            ordersBox.textContent = "Error: " + error.message;
        });
}