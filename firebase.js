const firebaseConfig = {
    apiKey: "AIzaSyDL51XfCetx9GtxjlRtVKsJJBGHnCwQLvQ",
    authDomain: "sarah-general-store.firebaseapp.com",
    projectId: "sarah-general-store",
    storageBucket: "sarah-general-store.firebasestorage.app",
    messagingSenderId: "39229720406",
    appId: "1:39229720406:web:f44ecd9770f9a272b738f7",
    measurementId: "G-09MCQHWS7K"
};

if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}

window.auth = firebase.auth();
window.db = firebase.firestore();