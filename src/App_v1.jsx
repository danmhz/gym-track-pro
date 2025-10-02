import React, { useState, useEffect, useCallback, createContext, useContext } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged, signOut, createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { getFirestore, setLogLevel, collection, doc, setDoc, onSnapshot, query, where, serverTimestamp, deleteDoc } from 'firebase/firestore';
import { Loader2, Calendar, Dumbbell, Activity, User, LogOut, ArrowRight, Save, X, Plus, Trash2, Home, AlertTriangle } from 'lucide-react';

// =================================================================
// 馃毃馃毃馃毃 PASO CR脥TICO: REEMPLAZA ESTAS CREDENCIALES CON TU PROPIA CONFIGURACI脫N DE FIREBASE 馃毃馃毃馃毃
// =================================================================
//const firebaseConfig = {
//  apiKey: "AIzaSyB1muc0_TdU8pfi7twUrVKC2v6REh0ZbgQ",
//  authDomain: "gymlab-v01.firebaseapp.com",
//  projectId: "gymlab-v01",
//  storageBucket: "gymlab-v01.firebasestorage.app",
//  messagingSenderId: "1062682737729",
//  appId: "1:1062682737729:web:e09dfe408db519a3a29ac0",
//  measurementId: "G-ZTMRG5BY52"
//};

const firebaseConfig = process.env.REACT_APP_FIREBASE_CONFIG 
    ? JSON.parse(process.env.REACT_APP_FIREBASE_CONFIG) 
    : null;

const appId = process.env.REACT_APP_APP_ID || 'default-app-id';
const APP_ID = firebaseConfig?.projectId || 'gym-track-pro-deployment';

const FirebaseContext = createContext(null);
//const initialAuthToken = process.env.REACT_APP_AUTH_TOKEN;

// Usamos el projectId como identificador 煤nico para los paths de Firestore
//const APP_ID = FIREBASE_CONFIG.projectId || 'gym-track-pro-deployment';

// =================================================================
// CONTEXTO DE FIREBASE Y ESTADO
// =================================================================


const useFirebase = () => useContext(FirebaseContext);

const FirebaseProvider = ({ children }) => {
    const [userId, setUserId] = useState(null);
    const [isAuthReady, setIsAuthReady] = useState(false);
    const [db, setDb] = useState(null);
    const [auth, setAuth] = useState(null);
    const [profile, setProfile] = useState({});

    // Funci贸n para obtener la ruta privada de un usuario
    const getPrivatePath = useCallback((collectionName, uid = userId) => {
        if (!uid || !APP_ID) return null;
        // La estructura de seguridad requiere /artifacts/{appId}/users/{userId}/{your_collection_name}
        return `artifacts/${APP_ID}/users/${uid}/${collectionName}`;
    }, [userId]);

    // Funci贸n para crear o actualizar el perfil de usuario en Firestore
    const ensureUserProfile = useCallback(async (uid, dbInstance) => {
        const userDocRef = doc(dbInstance, getPrivatePath('profile', uid), 'data');
        
        // Carga inicial del perfil
        const unsubscribeProfile = onSnapshot(userDocRef, (docSnap) => {
            if (docSnap.exists()) {
                setProfile(docSnap.data());
            } else {
                // Si el perfil no existe, cr茅alo con valores por defecto
                setDoc(userDocRef, { 
                    name: 'Nuevo Usuario', 
                    goal: 'Ganar m煤sculo',
                    createdAt: serverTimestamp()
                }, { merge: true })
                .then(() => console.log("Perfil inicial creado."))
                .catch(error => console.error("Error al crear perfil inicial:", error));
                setProfile({ name: 'Nuevo Usuario', goal: 'Ganar m煤sculo' });
            }
        }, (error) => {
            console.error("Error al escuchar el perfil:", error);
        });

        return unsubscribeProfile;
    }, [getPrivatePath]);

    // Referencia mutable para limpiar la suscripci贸n al perfil
    const unsubscribeProfileRef = { current: null };
    const setUnsubscribeProfile = (unsub) => { unsubscribeProfileRef.current = unsub; };


    // 1. Inicializaci贸n de Firebase
    useEffect(() => {
        let unsubscribeAuth;

        try {
           // if (!firebase_config.apiKey || firebase_config.apiKey === 'AIzaSyB1muc0_TdU8pfi7twUrVKC2v6REh0ZbgQ') {
					//console.error("initializeApp devolvió NULL. Configuración incorrecta o error de Firebase.")

            const app = initializeApp(firebaseConfig);
			if (!app) { // <-- Agrega esta verificación
                console.error("initializeApp devolvió NULL. Configuración incorrecta o error de Firebase.")
                setIsAuthReady(true);
                return;
            }
            const authInstance = getAuth(app);
            const dbInstance = getFirestore(app);
            setDb(dbInstance);
            setAuth(authInstance);
            setLogLevel('Debug');

            // 2. Listener de Estado de Autenticaci贸n
            unsubscribeAuth = onAuthStateChanged(authInstance, (user) => {
                if (user) {
                    setUserId(user.uid);
                    console.log('Autenticaci贸n exitosa. User ID:', user.uid);
                    // 3. Suscribirse al perfil despu茅s de la autenticaci贸n
                    ensureUserProfile(user.uid, dbInstance)
                        .then(unsub => setUnsubscribeProfile(unsub));
                } else {
                    setUserId(null);
                    setProfile({});
                    // Limpia la suscripci贸n al perfil si existe
                    if (unsubscribeProfileRef.current) unsubscribeProfileRef.current();
                    console.log('Usuario desconectado.');
                }
                setIsAuthReady(true);
            });

            // 4. L贸gica de Inicio de Sesi贸n An贸nimo (para el primer inicio si es necesario)
            if (!authInstance.currentUser) {
                signInAnonymously(authInstance).catch(error => {
                    // Esto fallar谩 si las reglas de seguridad lo impiden, pero no es fatal.
                    console.warn("No se pudo iniciar sesi贸n an贸nimamente al inicio:", error.code);
                });
            }

        } catch (error) {
            console.error('Error fatal de Inicializaci贸n:', error);
            setIsAuthReady(true);
        }

        return () => {
            if (unsubscribeAuth) unsubscribeAuth(); // Limpiar el listener de auth
            if (unsubscribeProfileRef.current) unsubscribeProfileRef.current(); // Limpiar el listener de perfil
        };

    }, [getPrivatePath, ensureUserProfile]);


    // Funciones de Autenticaci贸n y Cierre de Sesi贸n
    const handleSignOut = useCallback(() => {
        if (auth) signOut(auth).catch(e => console.error("Error al cerrar sesi贸n:", e));
    }, [auth]);

    const value = {
        userId,
        isAuthReady,
        db,
        auth,
        profile,
        getPrivatePath,
        handleSignOut,
        setProfile
    };

    return (
        <FirebaseContext.Provider value={value}>
            {children}
        </FirebaseContext.Provider>
    );
};

// 1. P脕GINA DE RUTINA
const RutinaPage = () => {
    const { userId, db, getPrivatePath } = useFirebase();
    const [routines, setRoutines] = useState([]);
    const [currentRoutine, setCurrentRoutine] = useState({ name: 'Nueva Rutina', exercises: [] });
    const [newExercise, setNewExercise] = useState({ name: '', sets: 3, reps: 10 });

    // Suscripci贸n a Rutinas
    useEffect(() => {
        if (!db || !userId) return;

        const routinesRef = collection(db, getPrivatePath('routines'));
        const q = query(routinesRef);

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const fetchedRoutines = [];
            snapshot.forEach(doc => {
                fetchedRoutines.push({ id: doc.id, ...doc.data() });
            });
            setRoutines(fetchedRoutines);
            
            if (fetchedRoutines.length > 0) {
                const found = fetchedRoutines.find(r => r.id === currentRoutine.id);
                if (!found && !currentRoutine.id) {
                     // Si es la primera carga y no hay una seleccionada, toma la primera
                    setCurrentRoutine(fetchedRoutines[0]);
                } else if (!found && currentRoutine.id) {
                     // Si la rutina actual fue eliminada, selecciona la primera disponible
                    setCurrentRoutine(fetchedRoutines[0]);
                } else if (found) {
                    // Si existe, actualiza el estado por si hubo un cambio remoto
                    setCurrentRoutine(found);
                }
            } else if (currentRoutine.id) {
                 // Si no hay rutinas en la base de datos pero el estado ten铆a un ID, reinicia a 'Nueva'
                setCurrentRoutine({ name: 'Nueva Rutina', exercises: [] });
            }
        }, (error) => console.error("Error al cargar rutinas:", error));

        return () => unsubscribe();
    }, [db, userId, getPrivatePath, currentRoutine.id]);


    const handleAddExercise = () => {
        if (newExercise.name.trim()) {
            setCurrentRoutine(prev => ({
                ...prev,
                exercises: [...prev.exercises, newExercise]
            }));
            setNewExercise({ name: '', sets: 3, reps: 10 });
        }
    };

    const handleDeleteExercise = (index) => {
        setCurrentRoutine(prev => ({
            ...prev,
            exercises: prev.exercises.filter((_, i) => i !== index)
        }));
    };
    
    const handleDeleteRoutine = async () => {
        if (!db || !userId || !currentRoutine.id) return;
        
        if (window.confirm("驴Est谩s seguro de que quieres eliminar esta rutina? Esta acci贸n es irreversible.")) {
            try {
                const routinesRef = collection(db, getPrivatePath('routines'));
                const docRef = doc(routinesRef, currentRoutine.id);
                await deleteDoc(docRef);
                alert('Rutina eliminada exitosamente.');
                // Forzar la selecci贸n de una nueva rutina
                setCurrentRoutine({ name: 'Nueva Rutina', exercises: [] });
            } catch (error) {
                console.error("Error al eliminar rutina:", error);
                alert('Error al eliminar rutina. Revisa la consola.');
            }
        }
    };

    const handleSaveRoutine = async () => {
        if (!db || !userId) return;

        const routinesRef = collection(db, getPrivatePath('routines'));
        const docRef = currentRoutine.id ? doc(routinesRef, currentRoutine.id) : doc(routinesRef);
        
        try {
            await setDoc(docRef, {
                name: currentRoutine.name,
                exercises: currentRoutine.exercises,
                lastUpdated: serverTimestamp()
            });
            // Si es una nueva rutina, el listener de onSnapshot la detectar谩 y actualizar谩 currentRoutine con el ID.
            alert('Rutina guardada exitosamente.');
        } catch (error) {
            console.error("Error al guardar rutina:", error);
            alert('Error al guardar rutina. Revisa la consola.');
        }
    };

    const handleSelectRoutine = (routine) => {
        setCurrentRoutine(routine);
    };
    
    const handleNewRoutine = () => {
        setCurrentRoutine({ name: 'Nueva Rutina', exercises: [] });
    };

    return (        
		<div className="bg-gray-800 p-6 rounded-xl shadow-lg border border-gray-700 text-white">		
            <h2 className="text-2xl font-bold text-gray-800 mb-6 flex items-center">
                <Dumbbell className="w-6 h-6 mr-3 text-blue-600"/> Planificador de Rutina
            </h2>
            
            {/* Selector de Rutinas Existentes */}
            <div className="mb-6 flex items-end space-x-2">
                <div className="flex-grow">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Seleccionar/Editar Rutina:</label>
                    <select
                        onChange={(e) => {
                            const selectedId = e.target.value;
                            if (selectedId === 'new') {
                                handleNewRoutine();
                            } else {
                                const selectedRoutine = routines.find(r => r.id === selectedId);
                                if (selectedRoutine) handleSelectRoutine(selectedRoutine);
                            }
                        }}
                        value={currentRoutine.id || 'new'}                        						
						className="w-full p-3 bg-gray-900 text-white border border-gray-700 rounded-lg font-semibold text-lg focus:ring-blue-500 focus:border-blue-500"
                    >
                        <option value="new">-- Crear Nueva Rutina --</option>
                        {routines.map(r => (
                            <option key={r.id} value={r.id}>{r.name}</option>
                        ))}
                    </select>
                </div>
                 <button
                    onClick={handleNewRoutine}
                    className="p-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition"
                    title="Crear Nueva Rutina"
                >
                    <Plus className="w-5 h-5"/>
                </button>
            </div>

            {/* Nombre de la Rutina */}
            <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-1">Nombre de la Rutina:</label>
                <input
                    type="text"
                    value={currentRoutine.name}
                    onChange={(e) => setCurrentRoutine(prev => ({ ...prev, name: e.target.value }))}
                    className="w-full p-3 border border-gray-300 rounded-lg font-semibold text-lg focus:ring-blue-500 focus:border-blue-500"
                    placeholder="Ej: Push/Pull/Legs"
                />
            </div>

            {/* Lista de Ejercicios */}
            <h3 className="text-xl font-semibold text-gray-700 mb-4 border-b pb-2">Ejercicios ({currentRoutine.exercises.length})</h3>
            <div className="space-y-4 mb-6 max-h-64 overflow-y-auto pr-2">
                {currentRoutine.exercises.map((ex, index) => (                    
					<div key={index} className="flex justify-between items-center p-3 bg-gray-700 rounded-lg border border-gray-600">
                        <div className="font-medium text-gray-800">
                            {ex.name}
                            <span className="text-sm text-gray-500 ml-3">({ex.sets}x{ex.reps})</span>
                        </div>
                        <button 
                            onClick={() => handleDeleteExercise(index)}
                            className="text-red-500 hover:text-red-700 p-1 rounded-full hover:bg-red-100 transition"
                        >
                            <Trash2 className="w-5 h-5"/>
                        </button>
                    </div>
                ))}
            </div>

            {/* Formulario para Agregar Nuevo Ejercicio */}
            <h3 className="text-xl font-semibold text-gray-700 mb-4 border-b pb-2">Agregar Ejercicio</h3>
            <div className="grid grid-cols-3 gap-3 mb-6">
                <input
                    type="text"
                    placeholder="Nombre Ejercicio"
                    value={newExercise.name}
                    onChange={(e) => setNewExercise(prev => ({ ...prev, name: e.target.value }))}
                    className="col-span-3 sm:col-span-1 p-3 border border-gray-300 rounded-lg"
                />
                <input
                    type="number"
                    placeholder="Sets"
                    value={newExercise.sets}
                    onChange={(e) => setNewExercise(prev => ({ ...prev, sets: parseInt(e.target.value) || 0 }))}
                    className="col-span-3 sm:col-span-1 p-3 border border-gray-300 rounded-lg"
                />
                <input
                    type="number"
                    placeholder="Reps"
                    value={newExercise.reps}
                    onChange={(e) => setNewExercise(prev => ({ ...prev, reps: parseInt(e.target.value) || 0 }))}
                    className="col-span-3 sm:col-span-1 p-3 border border-gray-300 rounded-lg"
                />
            </div>
            <button
                onClick={handleAddExercise}
                disabled={!newExercise.name.trim()}
                className="w-full bg-green-600 text-white py-3 rounded-lg font-semibold shadow-md hover:bg-green-700 transition duration-150 disabled:opacity-50 flex items-center justify-center"
            >
                <Plus className="w-5 h-5 mr-2"/>
                A帽adir a Rutina
            </button>
            
            {/* Botones Guardar y Eliminar */}
            <div className="flex space-x-4 mt-4">
                 <button
                    onClick={handleSaveRoutine}
                    className="flex-grow bg-blue-600 text-white py-3 rounded-lg font-semibold shadow-xl hover:bg-blue-700 transition duration-150 flex items-center justify-center"
                >
                    <Save className="w-5 h-5 mr-2"/>
                    Guardar Rutina
                </button>
                 {currentRoutine.id && (
                    <button
                        onClick={handleDeleteRoutine}
                        className="bg-red-500 text-white py-3 px-4 rounded-lg font-semibold shadow-xl hover:bg-red-600 transition duration-150 flex items-center justify-center"
                        title="Eliminar Rutina Actual"
                    >
                        <Trash2 className="w-5 h-5"/>
                    </button>
                )}
            </div>
        </div>
    );
};

// 2. P脕GINA DE CALENDARIO (Placeholder)
const CalendarPage = () => {
    return (
        <div className="bg-white p-6 rounded-xl shadow-lg border border-gray-100 text-center">
            <h2 className="text-2xl font-bold text-gray-800 mb-4 flex items-center justify-center">
                <Calendar className="w-6 h-6 mr-3 text-blue-600"/> Calendario de Entrenamiento
            </h2>
            <p className="text-gray-600">
                Aqu铆 podr谩s programar tus rutinas guardadas y ver tu historial de entrenamiento.
            </p>
            <div className="mt-4 p-4 bg-blue-50 rounded-lg">
                <p className="text-sm text-blue-700">Funcionalidad Pendiente: Conectar rutinas con d铆as espec铆ficos.</p>
            </div>
        </div>
    );
};

// 3. P脕GINA DE EVOLUCI脫N (Perfil)
const EvolucionPage = () => {
    const { userId, db, getPrivatePath, profile, setProfile } = useFirebase();
    const [tempProfile, setTempProfile] = useState(profile);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        setTempProfile(profile);
    }, [profile]);
    
    const handleSaveProfile = async () => {
        if (!db || !userId) return;
        setIsSaving(true);
        const userDocRef = doc(db, getPrivatePath('profile'), 'data');

        try {
            await setDoc(userDocRef, tempProfile, { merge: true });
            setProfile(tempProfile); // Actualiza el estado local del contexto
            alert('Perfil actualizado exitosamente.');
        } catch (error) {
            console.error("Error al actualizar perfil:", error);
            alert('Error al guardar el perfil. Revisa la consola.');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="bg-white p-6 rounded-xl shadow-lg border border-gray-100">
            <h2 className="text-2xl font-bold text-gray-800 mb-6 flex items-center">
                <Activity className="w-6 h-6 mr-3 text-blue-600"/> Mi Perfil y Evoluci贸n
            </h2>
            
            <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">Nombre:</label>
                <input
                    type="text"
                    value={tempProfile.name || ''}
                    onChange={(e) => setTempProfile(prev => ({ ...prev, name: e.target.value }))}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                />
            </div>
            
            <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-1">Objetivo Fitness:</label>
                <input
                    type="text"
                    value={tempProfile.goal || ''}
                    onChange={(e) => setTempProfile(prev => ({ ...prev, goal: e.target.value }))}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                />
            </div>

            <button
                onClick={handleSaveProfile}
                disabled={isSaving}
                className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold shadow-md hover:bg-blue-700 transition duration-150 disabled:opacity-50 flex items-center justify-center"
            >
                {isSaving ? (
                    <>
                        <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                        Guardando...
                    </>
                ) : (
                    <>
                        <Save className="w-5 h-5 mr-2"/>
                        Guardar Perfil
                    </>
                )}
            </button>
            
            <div className="mt-8 p-4 bg-gray-50 rounded-lg border text-sm">
                <p className="font-semibold mb-2">Informaci贸n del Sistema:</p>
                <p>ID de Usuario: <span className="font-mono text-gray-700 text-xs break-all">{userId}</span></p>
                <p>App ID (Proyecto Firebase): <span className="font-mono text-gray-700 text-xs break-all">{APP_ID}</span></p>
            </div>
        </div>
    );
};

// 4. P脕GINA DE AUTENTICACI脫N
const AuthView = ({ setView }) => {
    const { auth, db, getPrivatePath } = useFirebase();
    const [isLogin, setIsLogin] = useState(true);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);

        try {
            if (isLogin) {
                await signInWithEmailAndPassword(auth, email, password);
            } else {
                const userCredential = await createUserWithEmailAndPassword(auth, email, password);
                
                // CRUCIAL: Crear el perfil inicial inmediatamente despu茅s del registro
                const newUserId = userCredential.user.uid;
                const userDocRef = doc(db, getPrivatePath('profile', newUserId), 'data');
                
                // Creaci贸n de perfil con datos iniciales
                await setDoc(userDocRef, { 
                    name: 'Nuevo Usuario', 
                    goal: 'Sin objetivo definido',
                    createdAt: serverTimestamp()
                });
            }
        } catch (e) {
            console.error("Error de autenticaci贸n:", e);
            // Mapeo de errores de Firebase comunes
            let displayError = e.message.replace('Firebase: ', '');
            if (e.code === 'auth/invalid-email') displayError = 'El formato del correo electr贸nico es inv谩lido.';
            if (e.code === 'auth/user-not-found') displayError = 'No existe una cuenta con ese correo.';
            if (e.code === 'auth/wrong-password') displayError = 'Contrase帽a incorrecta.';
            if (e.code === 'auth/email-already-in-use') displayError = 'El correo ya est谩 registrado.';

            setError(displayError);
        } finally {
            setIsLoading(false);
        }
    };

    // Funci贸n para manejar el inicio de sesi贸n an贸nimo con un simple bot贸n
    const handleSignInAnonymously = async () => {
        if (!auth) return;
        setIsLoading(true);
        try {
            await signInAnonymously(auth);
        } catch (error) {
            console.error("Error al iniciar sesi贸n an贸nimamente:", error);
            setError('Error al iniciar como invitado.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="max-w-md w-full mx-auto bg-white p-8 rounded-xl shadow-2xl border border-gray-200">
            <h2 className="text-3xl font-extrabold text-center text-blue-600 mb-6">{isLogin ? 'Iniciar Sesi贸n' : 'Crear Cuenta'}</h2>
            
            <form onSubmit={handleSubmit} className="space-y-4">
                <input
                    type="email"
                    placeholder="Correo Electr贸nico"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500 transition"
                />
                <input
                    type="password"
                    placeholder="Contrase帽a"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500 transition"
                />

                {error && (
                    <div className="p-3 bg-red-100 border border-red-400 text-red-700 rounded-lg text-sm flex items-center">
                        <AlertTriangle className="w-4 h-4 mr-2"/> {error}
                    </div>
                )}

                <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold shadow-lg hover:bg-blue-700 transition duration-150 disabled:opacity-50 flex items-center justify-center"
                >
                    {isLoading ? (
                        <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                    ) : (
                        isLogin ? 'Iniciar Sesi贸n' : 'Registrarse'
                    )}
                </button>
            </form>
            
            <button
                onClick={() => setIsLogin(!isLogin)}
                className="w-full mt-4 text-sm text-blue-600 hover:text-blue-800 transition flex items-center justify-center"
            >
                {isLogin ? '驴No tienes cuenta? Reg铆strate' : '驴Ya tienes cuenta? Inicia Sesi贸n'}
                <ArrowRight className="w-4 h-4 ml-1"/>
            </button>
            <div className="relative flex items-center my-6">
                <div className="flex-grow border-t border-gray-300"></div>
                <span className="flex-shrink mx-4 text-gray-400 text-sm">O</span>
                <div className="flex-grow border-t border-gray-300"></div>
            </div>
            <button
                onClick={handleSignInAnonymously}
                disabled={isLoading}
                className="w-full bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold shadow-sm hover:bg-gray-300 transition duration-150 disabled:opacity-50 flex items-center justify-center"
            >
                {isLoading ? (
                    <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                ) : (
                    <>
                        <Home className="w-5 h-5 mr-2"/>
                        Continuar como Invitado
                    </>
                )}
            </button>
        </div>
    );
};


// 5. COMPONENTE PRINCIPAL DE NAVEGACI脫N
const MainApp = () => {
    const { profile, handleSignOut, userId } = useFirebase();
    const [view, setView] = useState('rutina'); // Estado local para la navegaci贸n

    const renderPage = () => {
        switch (view) {
            case 'rutina':
                return <RutinaPage />;
            case 'calendario':
                return <CalendarPage />;
            case 'evolucion':
                return <EvolucionPage />;
            default:
                return <RutinaPage />;
        }
    };

    const navItems = [
        { key: 'rutina', label: 'Rutina', icon: Dumbbell },
        { key: 'calendario', label: 'Calendario', icon: Calendar },
        { key: 'evolucion', label: 'Evoluci贸n', icon: Activity },
    ];
    
    // Funci贸n para manejar la simulaci贸n de confirmaci贸n/alerta ya que no usamos window.confirm
    // En un entorno de desarrollo real esto no es necesario.
    const confirm = (message) => window.confirm(message);
    window.confirm = confirm;
    window.alert = (message) => console.log('ALERT:', message);

    return (        
		<div className="flex flex-col min-h-screen bg-gray-900 text-gray-100">
            {/* Header y Navegaci贸n Principal */}            			
			<header className="bg-gray-900 shadow-xl sticky top-0 z-20 border-b border-blue-600">
                <div className="container mx-auto p-4 flex justify-between items-center flex-wrap">                    
					<h1 className="text-3xl font-extrabold text-white ...">
                        <span className="text-blue-600">GymTrack</span> Pro
                    </h1>
                    
                    {/* Botones de Navegaci贸n */}
                    <nav className="flex space-x-2 md:space-x-4">
                        {navItems.map(item => (
                            <button
                                key={item.key}
                                onClick={() => setView(item.key)}
                                className={`flex items-center px-4 py-2 rounded-full font-semibold transition duration-150 ${
                                    view === item.key
                                        ? 'bg-blue-600 text-white shadow-lg'
                                        : 'text-gray-600 hover:bg-gray-100'
                                }`}
                            >
                                <item.icon className="w-5 h-5 mr-1"/>
                                <span className="hidden sm:inline">{item.label}</span>
                            </button>
                        ))}
                    </nav>

                    {/* Perfil y Logout */}
                    <div className="flex items-center space-x-3 mt-2 sm:mt-0">
                        <div className="text-right hidden sm:block">
                            <p className="text-sm font-semibold text-white">{profile.name || 'Invitado'}</p>
                            <p className="text-xs text-gray-300">{userId ? `ID: ${userId.slice(0, 5)}...` : 'An贸nimo'}</p>
                        </div>
                        <button
                            onClick={handleSignOut}
                            className="p-2 bg-red-700 text-white hover:bg-red-800 rounded-full hover:bg-red-200 transition"
                            title="Cerrar Sesi贸n"
                        >
                            <LogOut className="w-5 h-5"/>
                        </button>
                    </div>
                </div>
            </header>

            {/* Contenido de la P谩gina */}
            <main className="flex-grow container mx-auto p-4 sm:p-6 lg:p-8 max-w-6xl">
                {renderPage()}
            </main>
            
			<footer className="p-3 text-center text-xs text-gray-400 border-t border-gray-700 mt-auto">
                Aplicaci贸n GymTrack Pro - Desarrollado con React y Firebase.
            </footer>
        </div>
    );
};


// 6. COMPONENTE CONTENEDOR (Root)
const AppContainer = () => {
    const { userId, isAuthReady, auth } = useFirebase();
    const [showAuth, setShowAuth] = useState(false);

    // Si el usuario ya est谩 logueado (incluso an贸nimamente), vamos directo a la app.
    useEffect(() => {
        if (isAuthReady && userId) {
            setShowAuth(false);
        } else if (isAuthReady && !userId) {
             // Si auth est谩 listo y no hay usuario (ej. despu茅s de un signOut), mostramos la vista de autenticaci贸n.
            setShowAuth(true);
        }
    }, [isAuthReady, userId]);

    if (!isAuthReady) {
        return (
            <div className="min-h-screen bg-gray-100 flex flex-col items-center justify-center p-8">
                <Loader2 className="animate-spin h-16 w-16 text-blue-600 mb-4" />
                <p className="text-xl font-semibold text-gray-700">Conectando a GymTrack Pro...</p>
                <p className="text-sm text-gray-500 mt-2">Verificando estado de la sesi贸n...</p>
            </div>
        );
    }
    
    if (!userId && showAuth) {
        return (
            <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
                <AuthView />
            </div>
        );
    }

    if (userId) {
        return <MainApp />;
    }
    
    return (
        <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
            <Loader2 className="animate-spin h-16 w-16 text-blue-600 mb-4" />
        </div>
    );
};

// Exportar el componente principal envuelto en el proveedor de contexto
const ExportedApp = () => (
    <FirebaseProvider>
        <AppContainer />
    </FirebaseProvider>
);

export default ExportedApp;
