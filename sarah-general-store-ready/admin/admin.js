
const ADMIN_UID = "ojZDIttUxXN83eoT93rWh0nsrV82";

const auth = window.auth;
const db = window.db;

const loginSection = document.getElementById("loginSection");
const dashboard = document.getElementById("dashboard");

// LIVE LOCATION VARIABLES
let activeWatchId = null;
let activeOrderId = null;
let lastLocationUpdate = 0;

// ADMIN AUTHENTICATION
auth.onAuthStateChanged(user => {
    if (user && user.uid === ADMIN_UID) {
        loginSection.classList.add("hidden");
        dashboard.classList.remove("hidden");

        document.getElementById("adminStatus").textContent = "Admin Online";

        loadProducts();
        loadOrders();
    } else {
        dashboard.classList.add("hidden");
        loginSection.classList.remove("hidden");

        document.getElementById("adminStatus").textContent = "Not logged in";

        stopLocationSharing(false);

        if (user) auth.signOut();
    }
});

// LOGIN
document.getElementById("loginBtn").onclick = async () => {
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const message = document.getElementById("loginMessage");

    try {
        await auth.signInWithEmailAndPassword(email, password);
        message.textContent = "Login successful!";
    } catch (error) {
        message.textContent = error.message;
    }
};

// PRODUCT IMAGE PREVIEW
const productImageInput = document.getElementById("productImage");
const imagePreview = document.getElementById("imagePreview");
const uploadStatus = document.getElementById("uploadStatus");

productImageInput.addEventListener("change", () => {
    const file = productImageInput.files[0];
    if (!file) {
        imagePreview.style.display = "none";
        imagePreview.removeAttribute("src");
        return;
    }

    if (!file.type.startsWith("image/")) {
        alert("Please select a valid image file.");
        productImageInput.value = "";
        imagePreview.style.display = "none";
        return;
    }

    if (imagePreview.dataset.objectUrl) URL.revokeObjectURL(imagePreview.dataset.objectUrl);
    const objectUrl = URL.createObjectURL(file);
    imagePreview.dataset.objectUrl = objectUrl;
    imagePreview.src = objectUrl;
    imagePreview.style.display = "block";
});

// COMPRESS IMAGE IN THE BROWSER FOR FIRESTORE
// Firestore document limit is 1 MiB, so keep the image data URL below ~650 KB.
function compressImageForFirestore(file) {
    return new Promise((resolve, reject) => {
        const objectUrl = URL.createObjectURL(file);
        const image = new Image();

        image.onload = () => {
            try {
                const canvas = document.createElement("canvas");
                const maxDimension = 1000;
                const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
                canvas.width = Math.max(1, Math.round(image.width * scale));
                canvas.height = Math.max(1, Math.round(image.height * scale));

                const context = canvas.getContext("2d", { alpha: false });
                context.fillStyle = "#ffffff";
                context.fillRect(0, 0, canvas.width, canvas.height);
                context.drawImage(image, 0, 0, canvas.width, canvas.height);

                let quality = 0.78;
                let dataUrl = canvas.toDataURL("image/jpeg", quality);

                while (dataUrl.length > 650 * 1024 && quality > 0.35) {
                    quality -= 0.08;
                    dataUrl = canvas.toDataURL("image/jpeg", quality);
                }

                URL.revokeObjectURL(objectUrl);

                if (dataUrl.length > 700 * 1024) {
                    reject(new Error("Image is still too large after compression. Please choose a smaller image."));
                    return;
                }

                resolve(dataUrl);
            } catch (error) {
                URL.revokeObjectURL(objectUrl);
                reject(error);
            }
        };

        image.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error("This image could not be opened. Please choose another image."));
        };

        image.src = objectUrl;
    });
}

// ADD PRODUCT: COMPRESS GALLERY IMAGE AND SAVE IT DIRECTLY IN FIRESTORE
// The image remains in the existing `image` field, so customer pages using product.image
// do not need a code change.
document.getElementById("addProductBtn").onclick = async () => {
    const name = document.getElementById("productName").value.trim();
    const price = Number(document.getElementById("productPrice").value);
    const description = document.getElementById("productDescription").value.trim();
    const file = productImageInput.files[0];
    const addButton = document.getElementById("addProductBtn");

    if (!name || !Number.isFinite(price) || price <= 0) {
        alert("Enter a product name and valid price.");
        return;
    }
    if (!file || !file.type.startsWith("image/")) {
        alert("Please choose a product image from your gallery.");
        return;
    }

    try {
        addButton.disabled = true;
        uploadStatus.textContent = "Compressing image...";

        const imageData = await compressImageForFirestore(file);
        uploadStatus.textContent = "Saving product...";

        await db.collection("products").add({
            name,
            price,
            description,
            image: imageData,
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        alert("Product added successfully!");
        document.getElementById("productName").value = "";
        document.getElementById("productPrice").value = "";
        document.getElementById("productDescription").value = "";
        productImageInput.value = "";
        imagePreview.style.display = "none";
        imagePreview.removeAttribute("src");
        uploadStatus.textContent = "";
        loadProducts();
    } catch (error) {
        console.error("Product save error:", error);
        alert("Could not save product: " + error.message);
        uploadStatus.textContent = "Save failed.";
    } finally {
        addButton.disabled = false;
    }
};

// LOAD PRODUCTS
async function loadProducts() {
    const list = document.getElementById("productList");
    list.textContent = "Loading products...";

    try {
        const snapshot = await db.collection("products").get();

        document.getElementById("totalProducts").textContent = snapshot.size;
        list.innerHTML = "";

        if (snapshot.empty) {
            list.textContent = "No products added yet.";
            return;
        }

        snapshot.forEach(doc => {
            const p = doc.data();

            const card = document.createElement("div");
            card.className = "product-card";

            if (p.image) {
                const productImg = document.createElement("img");
                productImg.src = p.image;
                productImg.alt = p.name || "Product image";
                productImg.style.width = "100px";
                productImg.style.height = "100px";
                productImg.style.objectFit = "cover";
                productImg.style.borderRadius = "10px";
                productImg.style.display = "block";
                productImg.style.marginBottom = "10px";
                card.appendChild(productImg);
            }

            const name = document.createElement("h3");
            name.textContent = p.name || "Unnamed Product";

            const price = document.createElement("p");
            price.textContent = "Rs. " + (p.price || 0);

            const edit = document.createElement("button");
            edit.textContent = "Edit";

            edit.onclick = async () => {
                const newName = prompt("Product name:", p.name);
                if (newName === null || !newName.trim()) return;

                const newPrice = prompt("Product price:", p.price);

                if (
                    newPrice === null ||
                    !Number.isFinite(Number(newPrice)) ||
                    Number(newPrice) <= 0
                ) return;

                try {
                    await db.collection("products").doc(doc.id).update({
                        name: newName.trim(),
                        price: Number(newPrice)
                    });

                    loadProducts();
                } catch (error) {
                    alert(error.message);
                }
            };

            const del = document.createElement("button");
            del.textContent = "Delete";
            del.style.background = "#c62828";

            del.onclick = async () => {
                if (confirm("Are you sure you want to delete this product?")) {
                    try {
                        await db.collection("products").doc(doc.id).delete();
                        loadProducts();
                    } catch (error) {
                        alert(error.message);
                    }
                }
            };

            card.append(name, price, edit, del);
            list.appendChild(card);
        });

    } catch (error) {
        list.textContent = error.message;
    }
}

// LOAD ORDERS
async function loadOrders() {
    const list = document.getElementById("orderList");

    list.textContent = "Loading orders...";

    const oldToolbar = document.getElementById("ordersToolbar");
    if (oldToolbar) oldToolbar.remove();

    try {
        const snapshot = await db.collection("orders").get();

        document.getElementById("totalOrders").textContent = snapshot.size;
        list.innerHTML = "";

        if (snapshot.empty) {
            list.textContent = "No orders received yet.";
            return;
        }

        const selectedOrders = new Set();

        // TOOLBAR
        const toolbar = document.createElement("div");
        toolbar.className = "orders-toolbar";
        toolbar.id = "ordersToolbar";

        const selectAllLabel = document.createElement("label");
        selectAllLabel.className = "select-all-label";

        const selectAll = document.createElement("input");
        selectAll.type = "checkbox";

        const selectText = document.createElement("span");
        selectText.textContent = "Select All Orders";

        selectAllLabel.append(selectAll, selectText);

        const selectedCount = document.createElement("span");
        selectedCount.className = "selected-count";
        selectedCount.textContent = "0 selected";

        const deleteSelected = document.createElement("button");
        deleteSelected.textContent = "Delete Selected";
        deleteSelected.className = "delete-selected-btn";
        deleteSelected.disabled = true;

        toolbar.append(selectAllLabel, selectedCount, deleteSelected);
        list.parentElement.insertBefore(toolbar, list);

        function updateSelection() {
            selectedCount.textContent = selectedOrders.size + " selected";
            deleteSelected.disabled = selectedOrders.size === 0;

            selectAll.checked =
                snapshot.size > 0 && selectedOrders.size === snapshot.size;

            selectAll.indeterminate =
                selectedOrders.size > 0 && selectedOrders.size < snapshot.size;
        }

        // SELECT ALL
        selectAll.onchange = () => {
            selectedOrders.clear();

            if (selectAll.checked) {
                snapshot.forEach(doc => selectedOrders.add(doc.id));
            }

            list.querySelectorAll(".order-select").forEach(checkbox => {
                checkbox.checked = selectedOrders.has(checkbox.dataset.id);
            });

            updateSelection();
        };

        // DELETE SELECTED
        deleteSelected.onclick = async () => {
            if (selectedOrders.size === 0) return;

            const ids = [...selectedOrders];

            if (!confirm(
                "Permanently delete all " + ids.length + " selected orders?"
            )) return;

            deleteSelected.disabled = true;

            try {
                for (let i = 0; i < ids.length; i += 450) {
                    const batch = db.batch();

                    ids.slice(i, i + 450).forEach(id => {
                        batch.delete(db.collection("orders").doc(id));
                    });

                    await batch.commit();
                }

                if (ids.includes(activeOrderId)) {
                    stopLocationSharing(false);
                }

                alert(ids.length + " orders deleted successfully!");
                loadOrders();

            } catch (error) {
                alert("Delete Error: " + error.message);
                loadOrders();
            }
        };

        // ORDER CARDS
        snapshot.forEach(doc => {
            const order = doc.data();

            const card = document.createElement("div");
            card.className = "order-card";

            // CHECKBOX
            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.className = "order-select";
            checkbox.dataset.id = doc.id;

            checkbox.onchange = () => {
                if (checkbox.checked) {
                    selectedOrders.add(doc.id);
                } else {
                    selectedOrders.delete(doc.id);
                }

                updateSelection();
            };

            // HEADER
            const header = document.createElement("div");
            header.className = "order-header";

            const heading = document.createElement("h3");
            heading.textContent = "Order #" + doc.id;

            const badge = document.createElement("span");
            badge.className = "order-status";
            badge.textContent = order.status || "New Order";

            header.append(heading, badge);

            // CUSTOMER INFORMATION
            const customerBox = document.createElement("div");
            customerBox.className = "order-info";

            const customerTitle = document.createElement("h4");
            customerTitle.textContent = "Customer Information";

            const customer = document.createElement("p");
            customer.textContent = "Name: " + (order.customerName || "Not provided");

            const phone = document.createElement("p");
            phone.textContent = "Phone: " + (order.customerPhone || "Not provided");

            const address = document.createElement("p");
            address.textContent = "Address: " + (order.customerAddress || "Not provided");

            customerBox.append(customerTitle, customer, phone, address);
            // VIEW CUSTOMER LOCATION ON MAP
if (
    order.customerLocation &&
    order.customerLocation.latitude &&
    order.customerLocation.longitude
) {
    const mapButton = document.createElement("button");

    mapButton.textContent = "📍 View Customer Location";
    mapButton.className = "update-order-btn";
    mapButton.style.marginTop = "10px";

    mapButton.onclick = () => {
        const lat = order.customerLocation.latitude;
        const lng = order.customerLocation.longitude;

        const mapURL = `https://www.google.com/maps?q=${lat},${lng}`;

        window.open(mapURL, "_blank");
    };

    customerBox.appendChild(mapButton);
} else {
    const noLocation = document.createElement("p");
    noLocation.textContent = "Customer location not available.";
    customerBox.appendChild(noLocation);
}

            // TOTAL
            const total = document.createElement("h3");
            total.className = "order-total";
            total.textContent = "Total: Rs. " + (order.total || 0);

            const payment = document.createElement("p");
            payment.textContent = "Payment: " + (order.payment || "Not provided");

            const date = document.createElement("p");

            if (order.createdAt && order.createdAt.toDate) {
                date.textContent = "Date: " + order.createdAt.toDate().toLocaleString();
            } else {
                date.textContent = "Date: Not available";
            }

            // VIEW DETAILS
            const detailsButton = document.createElement("button");
            detailsButton.textContent = "View Details";
            detailsButton.className = "view-order-btn";
            detailsButton.onclick = () => showOrderDetails(doc.id, order);

            // STATUS
            const statusSelect = document.createElement("select");
            statusSelect.className = "order-status-select";

            const statuses = [
                "New Order",
                "Confirmed",
                "Preparing",
                "Out for Delivery",
                "On Location",
                "Delivered",
                "Cancelled"
            ];

            statuses.forEach(value => {
                const option = document.createElement("option");
                option.value = value;
                option.textContent = value;
                option.selected = (order.status || "New Order") === value;
                statusSelect.appendChild(option);
            });

            // UPDATE STATUS
            const updateButton = document.createElement("button");
            updateButton.textContent = "Update Status";
            updateButton.className = "update-order-btn";

            updateButton.onclick = async () => {
                try {
                    const newStatus = statusSelect.value;

                    await db.collection("orders").doc(doc.id).update({
                        status: newStatus
                    });

                    if (
                        newStatus === "Delivered" ||
                        newStatus === "Cancelled"
                    ) {
                        if (activeOrderId === doc.id) {
                            stopLocationSharing(true);
                        }
                    }

                    alert("Order status updated!");
                    loadOrders();

                } catch (error) {
                    alert("Update Error: " + error.message);
                }
            };

            // LOCATION SHARING AREA
            const locationArea = document.createElement("div");
            locationArea.style.marginTop = "12px";

            const locationInfo = document.createElement("p");
            locationInfo.textContent = order.riderLocation
                ? "Last location saved. Customer can view it when tracking is connected."
                : "Location has not been shared yet.";

            locationArea.appendChild(locationInfo);

            if (order.status === "Out for Delivery" ||
                order.status === "On Location") {

                const shareButton = document.createElement("button");
                shareButton.textContent =
                    activeOrderId === doc.id
                        ? "Location Sharing Active"
                        : "Share My Location";

                shareButton.className = "update-order-btn";

                shareButton.disabled = activeOrderId === doc.id;

                shareButton.onclick = () => {
                    startLocationSharing(doc.id);
                };

                const stopButton = document.createElement("button");
                stopButton.textContent = "Stop Sharing";
                stopButton.style.background = "#c62828";
                stopButton.style.marginLeft = "8px";

                stopButton.disabled = activeOrderId !== doc.id;

                stopButton.onclick = () => {
                    stopLocationSharing(true);
                };

                locationArea.append(shareButton, stopButton);
            }

            // DELETE ONE ORDER
            const deleteButton = document.createElement("button");
            deleteButton.textContent = "Delete Order";
            deleteButton.className = "delete-order-btn";

            deleteButton.onclick = async () => {
                if (!confirm("Permanently delete this order?")) return;

                try {
                    if (activeOrderId === doc.id) {
                        stopLocationSharing(false);
                    }

                    await db.collection("orders").doc(doc.id).delete();
                    alert("Order deleted successfully!");
                    loadOrders();
                } catch (error) {
                    alert("Delete Error: " + error.message);
                }
            };

            // ACTIONS
            const actions = document.createElement("div");
            actions.className = "order-actions";

            actions.append(
                detailsButton,
                statusSelect,
                updateButton,
                deleteButton
            );

            card.append(
                checkbox,
                header,
                customerBox,
                total,
                payment,
                date,
                actions,
                locationArea
            );

            list.appendChild(card);
        });

    } catch (error) {
        list.textContent = "Error loading orders: " + error.message;
    }
}

// START LIVE LOCATION SHARING
function startLocationSharing(orderId) {
    if (!navigator.geolocation) {
        alert("Your browser does not support location sharing.");
        return;
    }

    if (!window.isSecureContext) {
        alert("Location sharing requires HTTPS or localhost. Open your website using a secure HTTPS address.");
        return;
    }

    if (!confirm("Do you want to share your live location with this order's customer?")) {
        return;
    }

    // Stop previous order sharing if another order is selected
    if (activeWatchId !== null) {
        navigator.geolocation.clearWatch(activeWatchId);
        activeWatchId = null;
    }

    activeOrderId = orderId;
    lastLocationUpdate = 0;

    alert("Location sharing started. Keep this page open while delivering.");

    activeWatchId = navigator.geolocation.watchPosition(
        async position => {
            const now = Date.now();

            // Update Firestore at most once every 10 seconds
            if (now - lastLocationUpdate < 10000) return;

            lastLocationUpdate = now;

            const latitude = position.coords.latitude;
            const longitude = position.coords.longitude;

            try {
                await db.collection("orders").doc(orderId).update({
                    riderLocation: {
                        latitude: latitude,
                        longitude: longitude,
                        accuracy: position.coords.accuracy
                    },
                    riderLocationUpdatedAt:
                        firebase.firestore.FieldValue.serverTimestamp(),
                    riderSharing: true
                });

                console.log("Rider location updated:", latitude, longitude);

            } catch (error) {
                console.error("Location update error:", error);
                alert("Could not save location: " + error.message);
                stopLocationSharing(false);
            }
        },
        error => {
            let message = "Could not get your location.";

            if (error.code === 1) {
                message = "Location permission denied. Please allow location access in your browser.";
            } else if (error.code === 2) {
                message = "Your current location is unavailable.";
            } else if (error.code === 3) {
                message = "Location request timed out. Try again.";
            }

            alert(message);
            stopLocationSharing(false);
        },
        {
            enableHighAccuracy: true,
            maximumAge: 5000,
            timeout: 20000
        }
    );

    loadOrders();
}

// STOP LIVE LOCATION SHARING
async function stopLocationSharing(updateDatabase = true) {
    const oldOrderId = activeOrderId;

    if (activeWatchId !== null) {
        navigator.geolocation.clearWatch(activeWatchId);
        activeWatchId = null;
    }

    activeOrderId = null;
    lastLocationUpdate = 0;

    if (updateDatabase && oldOrderId) {
        try {
            await db.collection("orders").doc(oldOrderId).update({
                riderSharing: false
            });
        } catch (error) {
            console.error("Could not update sharing status:", error);
        }
    }

    if (document.getElementById("orderList")) {
        loadOrders();
    }
}

// VIEW ORDER DETAILS
function showOrderDetails(orderId, order) {
    const items = Array.isArray(order.items) ? order.items : [];

    const overlay = document.createElement("div");
    overlay.className = "order-modal-overlay";

    const modal = document.createElement("div");
    modal.className = "order-modal";

    const heading = document.createElement("h2");
    heading.textContent = "Order Details";

    const id = document.createElement("p");
    id.textContent = "Order ID: " + orderId;

    const customer = document.createElement("h3");
    customer.textContent = "Customer Information";

    const name = document.createElement("p");
    name.textContent = "Name: " + (order.customerName || "Not provided");

    const phone = document.createElement("p");
    phone.textContent = "Phone: " + (order.customerPhone || "Not provided");

    const address = document.createElement("p");
    address.textContent = "Address: " + (order.customerAddress || "Not provided");

    const productsHeading = document.createElement("h3");
    productsHeading.textContent = "Ordered Products";

    const products = document.createElement("div");
    products.className = "modal-products";

    if (items.length === 0) {
        const empty = document.createElement("p");
        empty.textContent = "No product details available.";
        products.appendChild(empty);
    }

    items.forEach((item, index) => {
        const row = document.createElement("div");
        row.className = "modal-product-row";

        const productName = document.createElement("strong");
        productName.textContent = (index + 1) + ". " + (item.name || "Product");

        const quantity = document.createElement("p");
        quantity.textContent = "Quantity: " + (item.quantity || 0);

        const price = document.createElement("p");
        price.textContent = "Price: Rs. " + (item.price || 0);

        const subtotal = document.createElement("p");
        subtotal.textContent = "Subtotal: Rs. " +
            ((item.price || 0) * (item.quantity || 0));

        row.append(productName, quantity, price, subtotal);
        products.appendChild(row);
    });

    const total = document.createElement("h2");
    total.textContent = "Grand Total: Rs. " + (order.total || 0);

    const payment = document.createElement("p");
    payment.textContent = "Payment: " + (order.payment || "Not provided");

    const status = document.createElement("p");
    status.textContent = "Status: " + (order.status || "Unknown");

    const close = document.createElement("button");
    close.textContent = "Close";
    close.className = "modal-close-btn";
    close.onclick = () => overlay.remove();

    modal.append(
        heading,
        id,
        customer,
        name,
        phone,
        address,
        productsHeading,
        products,
        total,
        payment,
        status,
        close
    );

    overlay.appendChild(modal);

    overlay.onclick = event => {
        if (event.target === overlay) overlay.remove();
    };

    document.body.appendChild(overlay);
}

// LOGOUT
document.getElementById("logoutBtn").onclick = () => {
    stopLocationSharing(true);
    auth.signOut();
};
   





