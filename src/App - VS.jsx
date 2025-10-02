import React, { useState, useEffect, useCallback, createContext, useContext } from 'react';
import { initializeApp } from 'firebase/app';
//import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged, signOut, createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { getFirestore, setLogLevel, collection, doc, setDoc, onSnapshot, query, where, serverTimestamp, deleteDoc } from 'firebase/firestore';
import { Loader2, Calendar, Dumbbell, Activity, User, LogOut, Save, X, Plus, Trash2, AlertTriangle, Mail, ChevronLeft, ChevronRight, CheckCircle, Clock, BarChart3, Scale, ListPlus, TrendingUp } from 'lucide-react';

// =================================================================
// 🚨 Nota: Para el gráfico, se asume la disponibilidad de una biblioteca de gráficos.
// Como no podemos incluir bibliotecas externas como Chart.js en un solo archivo React,
// usaremos un componente placeholder (ChartComponent) que podría implementarse
// con librerías como Recharts, Nivo o D3 en un entorno real.
// =================================================================

// =================================================================
// 🔥 CONFIGURACIÓN DE FIREBASE
// =================================================================

// Usar las variables globales proporcionadas por el entorno de Canvas.
const firebaseConfig = (typeof __firebase_config !== 'undefined' && __firebase_config)
    ? JSON.parse(__firebase_config)
    : (process.env.REACT_APP_FIREBASE_CONFIG ? JSON.parse(process.env.REACT_APP_FIREBASE_CONFIG) : null);

const APP_ID = (typeof __app_id !== 'undefined' ? __app_id : firebaseConfig?.projectId || 'gym-track-pro-deployment');
const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;

// =================================================================

let app, db, auth;
if (firebaseConfig) {
    try {
        app = initializeApp(firebaseConfig);
        db = getFirestore(app);
        auth = getAuth(app);
        // Descomentar para ver logs de Firestore si hay problemas de datos
        // setLogLevel('debug'); 
    } catch (e) {
        console.error("Error al inicializar Firebase:", e);
    }
} else {
    console.error("Firebase no inicializado: Falta firebaseConfig.");
}

// Contexto para el estado de la aplicación
const AppContext = createContext();

// Hook para usar el contexto
const useAppContext = () => useContext(AppContext);

// -------------------------------------------------------------------------------------
// UTILS
// -------------------------------------------------------------------------------------

/**
 * Obtiene la ruta de la colección privada del usuario en Firestore.
 */
const getPrivateCollectionPath = (userId, collectionName) => {
    // Ruta: /artifacts/{APP_ID}/users/{userId}/{collectionName}
    return `artifacts/${APP_ID}/users/${userId}/${collectionName}`;
};

/**
 * Obtiene la ruta de un documento privado.
 */
const getPrivateDocPath = (userId, collectionName, docId) => {
    return `${getPrivateCollectionPath(userId, collectionName)}/${docId}`;
};

// =====================================================================================
// CALENDARIO UTILS
// =====================================================================================

const DIAS_SEMANA = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MESES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

/**
 * Genera una matriz de días para el calendario de un mes dado.
 * @param {Date} date - Fecha dentro del mes deseado.
 * @returns {Array<Date|null>} Matriz de 6x7 días.
 */
const generateMonthCalendar = (date) => {
    const startOfMonth = new Date(date.getFullYear(), date.getMonth(), 1);
    const endOfMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0);
    
    // 0 = Domingo, 1 = Lunes, ..., 6 = Sábado
    const startDay = startOfMonth.getDay(); 
    const daysInMonth = endOfMonth.getDate();
    
    let days = [];
    
    // Días de relleno del mes anterior
    for (let i = 0; i < startDay; i++) {
        days.push(null);
    }
    
    // Días del mes actual
    for (let i = 1; i <= daysInMonth; i++) {
        days.push(new Date(date.getFullYear(), date.getMonth(), i));
    }

    // Días de relleno del mes siguiente
    while (days.length % 7 !== 0) {
        days.push(null);
    }
    
    return days;
};

// -------------------------------------------------------------------------------------
// VISTAS DE PÁGINA: CALENDARIO
// -------------------------------------------------------------------------------------

/**
 * Componente Modal para Planificar Rutina
 */
const PlanningModal = ({ date, routines, plannedRoutine, onPlan, onClose, onDelete }) => {
    const dateString = date.toLocaleDateString('es-ES', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    const [selectedRoutineId, setSelectedRoutineId] = useState(plannedRoutine ? plannedRoutine.routineId : '');

    const handlePlan = () => {
        if (selectedRoutineId) {
            const routine = routines.find(r => r.id === selectedRoutineId);
            onPlan(date, selectedRoutineId, routine.name);
        }
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-70 z-50 flex justify-center items-center p-4">
            <div className="bg-gray-800 p-6 rounded-xl shadow-2xl border border-gray-700 w-full max-w-sm">
                <div className="flex justify-between items-start border-b border-gray-700 pb-3 mb-4">
                    <h3 className="text-xl font-bold text-blue-400 flex items-center">
                        <Calendar className="mr-2 h-5 w-5" /> Planificar
                    </h3>
                    <button onClick={onClose} className="text-gray-400 hover:text-white transition">
                        <X className="h-6 w-6" />
                    </button>
                </div>
                
                <p className="text-gray-300 mb-4 font-semibold">{dateString}</p>

                {plannedRoutine ? (
                    <div className="mb-4 p-3 bg-gray-700 rounded-lg border border-gray-600">
                        <p className="text-sm text-gray-400">Rutina Asignada:</p>
                        <p className="text-lg font-bold text-white flex items-center">
                            <Dumbbell className="h-4 w-4 mr-2 text-green-400"/>
                            {plannedRoutine.routineName}
                        </p>
                    </div>
                ) : (
                    <div className="mb-4">
                        <label htmlFor="routine-select" className="block text-sm font-medium text-gray-400 mb-2">
                            Selecciona una Rutina
                        </label>
                        <select
                            id="routine-select"
                            value={selectedRoutineId}
                            onChange={(e) => setSelectedRoutineId(e.target.value)}
                            className="w-full p-3 bg-gray-900 text-white border border-gray-700 rounded-lg shadow-inner focus:ring-blue-500 focus:border-blue-500 transition"
                        >
                            <option value="">-- Elige una Rutina --</option>
                            {routines.map((r) => (
                                <option key={r.id} value={r.id}>{r.name}</option>
                            ))}
                        </select>
                        {routines.length === 0 && (
                            <p className="text-sm text-red-400 mt-2">No tienes rutinas. Ve a la sección Rutina para crear una.</p>
                        )}
                    </div>
                )}
                
                <div className="flex flex-col space-y-3">
                    {!plannedRoutine && (
                        <button
                            onClick={handlePlan}
                            disabled={!selectedRoutineId || routines.length === 0}
                            className="w-full p-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-50 transition"
                        >
                            <Clock className="h-4 w-4 mr-2 inline-block"/> Planificar Rutina
                        </button>
                    )}

                    {plannedRoutine && (
                        <button
                            onClick={() => onDelete(plannedRoutine.id)}
                            className="w-full p-3 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700 transition"
                        >
                            <Trash2 className="h-4 w-4 mr-2 inline-block"/> Eliminar Planificación
                        </button>
                    )}
                    
                    <button onClick={onClose} className="w-full p-3 bg-gray-600 text-white rounded-lg font-semibold hover:bg-gray-700 transition">
                        Cerrar
                    </button>
                </div>
            </div>
        </div>
    );
};


/**
 * Vista de Calendario y Planificación
 */
const CalendarPage = () => {
    const { routines, plannedSessions, planRoutine, deletePlannedSession, setMessage } = useAppContext();
    const [currentDate, setCurrentDate] = useState(new Date());
    const [selectedDay, setSelectedDay] = useState(null); // Date object
    const [planningModalOpen, setPlanningModalOpen] = useState(false);

    const monthCalendar = generateMonthCalendar(currentDate);
    const currentMonth = MESES[currentDate.getMonth()];
    const currentYear = currentDate.getFullYear();

    const getPlannedRoutine = (date) => {
        if (!date) return null;
        const dateKey = date.toISOString().split('T')[0];
        return plannedSessions.find(s => s.date === dateKey);
    };

    const handleNextMonth = () => {
        setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
    };

    const handlePrevMonth = () => {
        setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
    };
    
    const handleDayClick = (day) => {
        if (day) {
            setSelectedDay(day);
            setPlanningModalOpen(true);
        }
    };

    const handlePlan = async (date, routineId, routineName) => {
        try {
            await planRoutine(date, routineId, routineName);
            setMessage({ type: 'success', text: `Rutina "${routineName}" planificada para el ${date.toLocaleDateString()}.` });
            setPlanningModalOpen(false);
        } catch (error) {
            console.error("Error al planificar:", error);
            setMessage({ type: 'error', text: 'Error al planificar la rutina. Inténtalo de nuevo.' });
        }
    };
    
    const handleDelete = async (sessionId) => {
        try {
            if (window.confirm('¿Estás seguro de que quieres eliminar esta planificación?')) {
                await deletePlannedSession(sessionId);
                setMessage({ type: 'info', text: 'Planificación eliminada.' });
                setPlanningModalOpen(false);
            }
        } catch (error) {
            console.error("Error al eliminar planificación:", error);
            setMessage({ type: 'error', text: 'Error al eliminar la planificación. Inténtalo de nuevo.' });
        }
    };

    return (
        <div className="p-6 bg-gray-800 rounded-xl shadow-xl border border-gray-700 text-white max-w-4xl mx-auto w-full">
            <h2 className="text-3xl font-bold mb-6 text-blue-400 flex items-center">
                <Calendar className="mr-2 h-7 w-7" /> Planificador de Calendario
            </h2>

            {/* Navegación del mes */}
            <div className="flex justify-between items-center mb-6 p-3 bg-gray-700 rounded-lg shadow-inner">
                <button 
                    onClick={handlePrevMonth}
                    className="p-2 bg-gray-600 hover:bg-gray-500 rounded-full transition"
                    title="Mes Anterior"
                >
                    <ChevronLeft className="h-6 w-6" />
                </button>
                <h3 className="text-2xl font-extrabold text-white uppercase tracking-wider">
                    {currentMonth} {currentYear}
                </h3>
                <button 
                    onClick={handleNextMonth}
                    className="p-2 bg-gray-600 hover:bg-gray-500 rounded-full transition"
                    title="Mes Siguiente"
                >
                    <ChevronRight className="h-6 w-6" />
                </button>
            </div>
            
            {/* Cabecera de Días de la Semana */}
            <div className="grid grid-cols-7 gap-1 mb-2 text-center font-semibold text-gray-400 text-sm">
                {DIAS_SEMANA.map(day => (
                    <div key={day} className="py-2">{day}</div>
                ))}
            </div>

            {/* Grid del Calendario */}
            <div className="grid grid-cols-7 gap-1">
                {monthCalendar.map((day, index) => {
                    if (!day) {
                        return <div key={index} className="h-24 bg-gray-800 rounded-lg"></div>; // Espacio vacío
                    }

                    const isToday = day.toDateString() === new Date().toDateString();
                    const isCurrentMonth = day.getMonth() === currentDate.getMonth();
                    const plannedSession = getPlannedRoutine(day);

                    return (
                        <div 
                            key={day.toISOString()} 
                            onClick={() => handleDayClick(day)}
                            className={`
                                h-24 p-2 rounded-lg cursor-pointer transition duration-150 relative overflow-hidden
                                ${isToday ? 'bg-blue-600 text-white border-2 border-yellow-400 shadow-lg' :
                                   isCurrentMonth ? 'bg-gray-700 hover:bg-gray-600' : 
                                   'bg-gray-700 text-gray-500 pointer-events-none opacity-50'
                                }
                            `}
                        >
                            <span className={`text-lg font-bold ${isToday ? 'text-white' : 'text-gray-200'}`}>
                                {day.getDate()}
                            </span>

                            {plannedSession && (
                                <div className="mt-1 p-1 text-xs bg-green-500 text-white rounded-md font-medium truncate flex items-center shadow-md">
                                    <Clock className="h-3 w-3 mr-1" />
                                    <span className='truncate'>{plannedSession.routineName}</span>
                                </div>
                            )}

                             {isToday && (
                                <span className="absolute bottom-1 right-1 text-xs font-semibold bg-white text-blue-600 px-1 rounded-full">HOY</span>
                            )}
                        </div>
                    );
                })}
            </div>
            
            {/* Modal de Planificación */}
            {planningModalOpen && selectedDay && (
                <PlanningModal 
                    date={selectedDay}
                    routines={routines}
                    plannedRoutine={getPlannedRoutine(selectedDay)}
                    onPlan={handlePlan}
                    onClose={() => setPlanningModalOpen(false)}
                    onDelete={handleDelete}
                />
            )}
        </div>
    );
};

// -------------------------------------------------------------------------------------
// VISTAS DE PÁGINA: EVOLUCIÓN
// -------------------------------------------------------------------------------------

/**
 * Componente Placeholder para el Gráfico
 */
const ChartComponent = ({ data, title, unit }) => {
    // Si tuvieramos Recharts o Chart.js, el gráfico se implementaría aquí.
    // Usamos un simple gráfico de barras basado en div para la simulación.
    
    // Obtener los últimos 7 puntos de datos para una vista limpia.
    const displayData = data.slice(-7);
    const maxVal = Math.max(...displayData.map(d => d.value), 0);
    const minVal = Math.min(...displayData.map(d => d.value), 0);

    return (
        <div className="p-4 bg-gray-700 rounded-lg border border-gray-600 shadow-lg">
            <h4 className="text-xl font-bold mb-4 text-white flex items-center">
                <BarChart3 className="h-5 w-5 mr-2 text-blue-400" />
                {title}
            </h4>
            <div className="h-64 flex items-end space-x-2 border-l border-b border-gray-500 pr-2">
                {displayData.length === 0 ? (
                    <p className="text-gray-400 italic p-4">No hay datos para mostrar en el gráfico.</p>
                ) : (
                    displayData.map((d, index) => {
                        const heightPct = maxVal > 0 ? (d.value - minVal + 1) / (maxVal - minVal + 1) * 100 : 0;
                        const barColor = d.value > displayData[0]?.value ? 'bg-green-500' : 'bg-red-500';

                        return (
                            <div key={index} className="flex flex-col items-center flex-grow h-full justify-end relative">
                                <div 
                                    className={`w-4 rounded-t-sm transition-all duration-500 ${barColor}`} 
                                    style={{ height: `${heightPct * 0.8 + 10}%` }} // 10% base
                                ></div>
                                <div className="text-xs text-gray-300 absolute -top-5 font-semibold">{d.value}{unit}</div>
                                <div className="text-xs text-gray-400 mt-1 truncate max-w-full">{new Date(d.date).toLocaleDateString('es-ES', { month: 'short', day: 'numeric' })}</div>
                            </div>
                        );
                    })
                )}
            </div>
            <p className="text-sm text-gray-500 mt-2">Mostrando los últimos {displayData.length} registros.</p>
        </div>
    );
};

/**
 * Componente para el Registro Histórico de Peso Corporal
 */
const WeightTracker = () => {
    const { bodyWeightHistory, addBodyWeightLog, setMessage } = useAppContext();
    const [weight, setWeight] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        const weightValue = parseFloat(weight);
        if (isNaN(weightValue) || weightValue <= 0) {
            setMessage({ type: 'error', text: 'Introduce un peso válido (mayor que 0).' });
            return;
        }

        setIsLoading(true);
        try {
            await addBodyWeightLog(weightValue);
            setMessage({ type: 'success', text: `Peso de ${weightValue}kg registrado.` });
            setWeight('');
        } catch (error) {
            console.error("Error al registrar peso:", error);
            setMessage({ type: 'error', text: 'Error al registrar el peso.' });
        } finally {
            setIsLoading(false);
            setTimeout(() => setMessage(null), 3000);
        }
    };

    // Formatear datos para el gráfico
    const chartData = bodyWeightHistory.map(log => ({
        date: log.date,
        value: log.weight,
    }));

    // Último peso registrado
    const lastWeight = bodyWeightHistory.length > 0 ? bodyWeightHistory[bodyWeightHistory.length - 1].weight : null;

    return (
        <div className="space-y-6">
            <h3 className="text-2xl font-bold text-white flex items-center border-b border-gray-700 pb-2 mb-4">
                <TrendingUp className="h-6 w-6 mr-2 text-blue-400" /> Mi Peso Corporal
            </h3>

            {/* Gráfico de Progreso de Peso */}
            <ChartComponent data={chartData} title="Histórico de Peso" unit="kg" />
            
            {/* Registro Actual */}
            <div className="p-4 bg-gray-700 rounded-lg shadow-md border border-gray-600">
                <p className="text-sm text-gray-400">Último Peso Registrado:</p>
                <p className="text-2xl font-extrabold text-green-400">
                    {lastWeight ? `${lastWeight} kg` : 'Sin registros'}
                </p>
            </div>

            {/* Formulario de Registro */}
            <form onSubmit={handleSubmit} className="p-4 bg-gray-700 rounded-lg shadow-md border border-gray-600">
                <label htmlFor="weight-input" className="block text-lg font-semibold text-white mb-2 flex items-center">
                    <Scale className="h-5 w-5 mr-2" />
                    Registrar Peso de Hoy (kg)
                </label>
                <div className="flex space-x-3">
                    <input
                        id="weight-input"
                        type="number"
                        step="0.1"
                        value={weight}
                        onChange={(e) => setWeight(e.target.value)}
                        placeholder="Ej. 75.5"
                        className="flex-grow p-3 bg-gray-900 text-white border border-gray-600 rounded-lg focus:ring-blue-500 focus:border-blue-500 shadow-inner"
                        disabled={isLoading}
                    />
                    <button
                        type="submit"
                        disabled={isLoading}
                        className="p-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-50 transition flex items-center justify-center"
                    >
                        {isLoading ? <Loader2 className="animate-spin h-5 w-5" /> : <ListPlus className="h-5 w-5 mr-1" />}
                        Guardar
                    </button>
                </div>
            </form>
            
        </div>
    );
};

/**
 * Componente para el Log de Entrenamientos Completados
 */
const LogsView = () => {
    const { completedWorkouts } = useAppContext();

    return (
        <div className="space-y-6">
            <h3 className="text-2xl font-bold text-white flex items-center border-b border-gray-700 pb-2 mb-4">
                <ListPlus className="h-6 w-6 mr-2 text-blue-400" /> Logs de Entrenamientos
            </h3>

            {completedWorkouts.length === 0 ? (
                <div className="p-6 bg-gray-700 rounded-lg border border-gray-600 text-center">
                    <Clock className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                    <p className="text-gray-300">Aún no hay entrenamientos registrados.</p>
                    <p className="text-sm text-gray-500 mt-1">Completa una rutina para ver tu historial aquí.</p>
                </div>
            ) : (
                <div className="space-y-4">
                    {completedWorkouts.map((log) => (
                        <div key={log.id} className="p-4 bg-gray-700 rounded-lg border border-gray-600 shadow-md">
                            <div className="flex justify-between items-center mb-2">
                                <span className="text-lg font-bold text-green-400 flex items-center">
                                    <Dumbbell className="h-5 w-5 mr-2" />
                                    {log.routineName}
                                </span>
                                <span className="text-sm text-gray-400">
                                    {new Date(log.date).toLocaleDateString('es-ES', { year: 'numeric', month: 'short', day: 'numeric' })}
                                </span>
                            </div>
                            <p className="text-gray-300 text-sm italic">
                                Total de {log.exercises?.length || 0} ejercicios registrados.
                            </p>
                            {/* Opcional: Mostrar detalles de los ejercicios si se capturan */}
                            <details className="mt-2 text-sm">
                                <summary className="text-blue-400 cursor-pointer font-medium hover:text-blue-300">
                                    Ver Ejercicios
                                </summary>
                                <ul className="mt-2 space-y-1 ml-4 list-disc text-gray-300">
                                    {log.exercises.map((ex, idx) => (
                                        <li key={idx}>
                                            {ex.name}: {ex.sets} sets x {ex.reps} reps
                                        </li>
                                    ))}
                                </ul>
                            </details>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};


/**
 * Vista de Evolución (Contenedor principal)
 */
const EvolucionPage = () => {
    return (
        <div className="p-6 bg-gray-800 rounded-xl shadow-xl border border-gray-700 text-white max-w-5xl mx-auto w-full">
            <h2 className="text-3xl font-bold mb-8 text-blue-400 flex items-center">
                <Activity className="mr-2 h-7 w-7" /> Progreso y Evolución
            </h2>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Columna de Logs de Entrenamiento */}
                <LogsView />
                
                {/* Columna de Seguimiento de Peso */}
                <WeightTracker />
            </div>

            <div className="mt-8 pt-4 border-t border-gray-700">
                 <h3 className="text-2xl font-bold text-white flex items-center border-b border-gray-700 pb-2 mb-4">
                    <Scale className="h-6 w-6 mr-2 text-blue-400" /> Gráfico de Progreso de Kilos (Ejemplo)
                 </h3>
                 <p className="text-gray-400 text-sm">
                    Aquí se mostrarían los gráficos de progreso de **ejercicios específicos** (ej. Press Banca), que se alimentarían con los datos de las series completadas en la colección `completedWorkouts`. Este es un placeholder funcional que usa los datos de peso corporal.
                 </p>
                 <ChartComponent data={[]} title="Volumen Total de Ejercicio (Futuro)" unit="kg" />
            </div>

        </div>
    );
};

// -------------------------------------------------------------------------------------
// Otras Vistas (Perfil y Rutina)
// -------------------------------------------------------------------------------------

/**
 * Componente de la Página de Perfil
 */
const ProfilePage = () => {
    const { auth, userId, setMessage } = useAppContext();
    const user = auth?.currentUser;

    const handleSignOut = async () => {
        try {
            await signOut(auth);
            setMessage({ type: 'info', text: 'Sesión cerrada exitosamente.' });
        } catch (error) {
            console.error("Error al cerrar sesión:", error);
            setMessage({ type: 'error', text: 'Error al cerrar sesión.' });
        }
    };

    return (
        <div className="p-6 bg-gray-800 rounded-xl shadow-xl border border-gray-700 text-white max-w-md mx-auto w-full">
            <h2 className="text-3xl font-bold mb-6 text-blue-400 flex items-center">
                <User className="mr-2 h-7 w-7" /> Perfil de Usuario
            </h2>

            <div className="space-y-4">
                <div className="p-3 bg-gray-700 rounded-lg border border-gray-600">
                    <p className="text-sm text-gray-400">Estado</p>
                    <p className="text-lg font-semibold">
                        {user?.isAnonymous ? 'Invitado (Anónimo)' : 'Autenticado'}
                    </p>
                </div>

                <div className="p-3 bg-gray-700 rounded-lg border border-gray-600 break-words">
                    <p className="text-sm text-gray-400">ID de Usuario (UUID)</p>
                    <p className="text-lg font-mono text-white mt-1">
                        {userId || 'Cargando...'}
                    </p>
                </div>

                {user?.email && (
                    <div className="p-3 bg-gray-700 rounded-lg border border-gray-600 flex items-center">
                        <Mail className="h-5 w-5 mr-2 text-gray-400" />
                        <div>
                            <p className="text-sm text-gray-400">Correo Electrónico</p>
                            <p className="text-lg font-semibold">{user.email}</p>
                        </div>
                    </div>
                )}
            </div>

            <button
                onClick={handleSignOut}
                className="w-full p-3 mt-8 bg-red-700 text-white rounded-lg font-semibold hover:bg-red-800 transition duration-150 flex items-center justify-center shadow-lg"
            >
                <LogOut className="h-5 w-5 mr-2" />
                Cerrar Sesión
            </button>
        </div>
    );
};

/**
 * RutinaPage (Componente principal del Planificador - CRUD de Rutinas)
 */
const RutinaPage = () => {
    const { userId, dispatch, routines, currentRoutine, saveRoutine, deleteRoutine } = useAppContext();
    const [selectedRoutineId, setSelectedRoutineId] = useState('');
    const [newRoutineName, setNewRoutineName] = useState('');
    const [exerciseName, setExerciseName] = useState('');
    const [sets, setSets] = useState(3);
    const [reps, setReps] = useState(10);
    const [localExercises, setLocalExercises] = useState([]);
    const [message, setMessage] = useState(null);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        // Inicializa el estado local con la rutina cargada o resetea para "Crear Nueva Rutina"
        if (currentRoutine) {
            setSelectedRoutineId(currentRoutine.id);
            setNewRoutineName(currentRoutine.name);
            setLocalExercises(Array.isArray(currentRoutine.exercises) ? currentRoutine.exercises : []);
        } else {
            setSelectedRoutineId('');
            setNewRoutineName('');
            setLocalExercises([]);
        }
    }, [currentRoutine]);

    const handleSelectRoutine = (e) => {
        const id = e.target.value;
        setSelectedRoutineId(id);
        if (id) {
            const routine = routines.find(r => r.id === id);
            dispatch({ type: 'SET_CURRENT_ROUTINE', payload: routine });
        } else {
            dispatch({ type: 'SET_CURRENT_ROUTINE', payload: null });
        }
    };

    const handleAddExercise = () => {
        if (!exerciseName || sets <= 0 || reps <= 0) {
            setMessage({ type: 'error', text: 'Por favor, completa el nombre, series y repeticiones.' });
            return;
        }
        const newExercise = {
            id: crypto.randomUUID(), 
            name: exerciseName,
            sets: sets,
            reps: reps,
        };
        setLocalExercises(prev => [...prev, newExercise]);
        setExerciseName('');
        setSets(3);
        setReps(10);
        setMessage({ type: 'success', text: `Ejercicio "${newExercise.name}" añadido temporalmente.` });
        setTimeout(() => setMessage(null), 3000);
    };

    const handleDeleteExercise = (id) => {
        setLocalExercises(prev => prev.filter(ex => ex.id !== id));
        setMessage({ type: 'info', text: 'Ejercicio eliminado.' });
        setTimeout(() => setMessage(null), 3000);
    };

    const handleSaveRoutine = async () => {
        if (!newRoutineName) {
            setMessage({ type: 'error', text: 'El nombre de la rutina es obligatorio.' });
            return;
        }
        if (localExercises.length === 0) {
            setMessage({ type: 'error', text: 'Debes añadir al menos un ejercicio a la rutina.' });
            return;
        }

        setIsSaving(true);
        const routineToSave = {
            name: newRoutineName,
            exercises: localExercises,
            timestamp: serverTimestamp(),
        };

        try {
            const isUpdating = currentRoutine && currentRoutine.id === selectedRoutineId && selectedRoutineId !== '';
            const routineId = isUpdating ? selectedRoutineId : null;

            const newId = await saveRoutine(routineId, routineToSave);
            
            if (!isUpdating) {
                // Forzamos la carga de la nueva rutina
                const newRoutine = { id: newId, ...routineToSave, createdAt: new Date() }; 
                dispatch({ type: 'SET_CURRENT_ROUTINE', payload: newRoutine }); 
                setSelectedRoutineId(newId);
                setMessage({ type: 'success', text: `Nueva rutina "${newRoutineName}" creada exitosamente.` });
            } else {
                setMessage({ type: 'success', text: `Rutina "${newRoutineName}" actualizada exitosamente.` });
            }

        } catch (error) {
            console.error("Error al guardar la rutina:", error);
            setMessage({ type: 'error', text: 'Error al guardar la rutina. Inténtalo de nuevo.' });
        } finally {
            setIsSaving(false);
            setTimeout(() => setMessage(null), 3000);
        }
    };

    const handleDeleteRoutine = async () => {
        if (!currentRoutine || !currentRoutine.id) return;
        
        if (!window.confirm(`¿Estás seguro de que quieres eliminar la rutina "${currentRoutine.name}"? Esta acción no se puede deshacer.`)) {
            return;
        }
        
         setIsSaving(true);
        try {
            const deletedName = currentRoutine.name;
            await deleteRoutine(currentRoutine.id);
            setSelectedRoutineId('');
            setNewRoutineName('');
            setLocalExercises([]);
            dispatch({ type: 'SET_CURRENT_ROUTINE', payload: null });
            setMessage({ type: 'info', text: `Rutina "${deletedName}" eliminada.` });
        } catch (error) {
            console.error("Error al eliminar la rutina:", error);
            setMessage({ type: 'error', text: 'Error al eliminar la rutina. Inténtalo de nuevo.' });
        } finally {
            setIsSaving(false);
            setTimeout(() => setMessage(null), 3000);
        }
    };

    return (
        <div className="bg-gray-800 p-6 rounded-xl shadow-2xl border border-gray-700 text-white max-w-4xl mx-auto w-full">
            <h2 className="text-3xl font-extrabold mb-6 text-blue-400 flex items-center">
                <Dumbbell className="mr-3 h-8 w-8" /> Planificador de Rutina
            </h2>

            {/* Mensajes de Alerta/Éxito */}
            {message && (
                <div className={`p-4 rounded-lg mb-4 flex items-center font-medium ${
                    message.type === 'error' ? 'bg-red-800 text-red-200 border border-red-700' :
                    message.type === 'success' ? 'bg-green-700 text-green-100 border border-green-600' :
                    'bg-blue-800 text-blue-200 border border-blue-700'
                }`}>
                    {message.type === 'error' && <AlertTriangle className="mr-2 h-5 w-5" />}
                    <p>{message.text}</p>
                </div>
            )}

            {/* Selector de Rutina y Botón de Eliminar */}
            <div className="mb-6 border-b border-gray-700 pb-4">
                <label htmlFor="routine-select" className="block text-sm font-medium text-gray-400 mb-2">
                    Seleccionar/Editar Rutina
                </label>
                <div className="flex space-x-3">
                    <select
                        id="routine-select"
                        value={selectedRoutineId}
                        onChange={handleSelectRoutine}
                        className="flex-grow p-3 bg-gray-900 text-white border border-gray-700 rounded-lg shadow-inner focus:ring-blue-500 focus:border-blue-500 transition duration-150"
                    >
                        <option value="">-- Crear Nueva Rutina --</option>
                        {routines.map((r) => (
                            <option key={r.id} value={r.id}>{r.name}</option>
                        ))}
                    </select>
                    {selectedRoutineId && (
                        <button
                            onClick={handleDeleteRoutine}
                            disabled={isSaving}
                            className="p-3 bg-red-700 text-white rounded-lg shadow-md hover:bg-red-800 disabled:opacity-50 transition duration-150 flex items-center justify-center"
                            title="Eliminar Rutina"
                        >
                            <Trash2 className="h-5 w-5" />
                        </button>
                    )}
                </div>
            </div>

            {/* Nombre de la Rutina */}
            <div className="mb-6">
                <label htmlFor="routine-name" className="block text-sm font-medium text-gray-400 mb-2">
                    Nombre de la Rutina
                </label>
                <input
                    type="text"
                    id="routine-name"
                    value={newRoutineName}
                    onChange={(e) => setNewRoutineName(e.target.value)}
                    placeholder="Rutina de Pecho y Tríceps"
                    className="w-full p-3 bg-gray-900 text-white border border-gray-700 rounded-lg shadow-inner focus:ring-blue-500 focus:border-blue-500 transition duration-150"
                />
            </div>

            {/* Sección de Ejercicios */}
            <h3 className="text-xl font-semibold mb-4 text-white border-b border-gray-700 pb-2 flex justify-between items-center">
                Ejercicios ({localExercises.length})
            </h3>
            
            {/* Lista de Ejercicios Actuales */}
            <div className="space-y-3 mb-6 max-h-60 overflow-y-auto pr-2">
                {localExercises.length > 0 ? (
                    localExercises.map((ex) => (
                        <div key={ex.id} className="flex justify-between items-center p-4 bg-gray-700 rounded-lg border border-gray-600 shadow-md">
                            <span className="font-medium text-lg text-white">
                                {ex.name} - {ex.sets}x{ex.reps}
                            </span>
                            <button
                                onClick={() => handleDeleteExercise(ex.id)}
                                className="text-red-400 hover:text-red-500 transition duration-150 p-1 rounded-full hover:bg-gray-600"
                            >
                                <Trash2 className="h-5 w-5" />
                            </button>
                        </div>
                    ))
                ) : (
                    <p className="text-gray-400 italic p-2">Aún no hay ejercicios añadidos a esta rutina.</p>
                )}
            </div>

            {/* Formulario para Agregar Ejercicio */}
            <div className="p-4 bg-gray-700 rounded-lg border border-gray-600 shadow-inner mb-6">
                <h4 className="text-lg font-semibold mb-3 text-white">Añadir Ejercicio</h4>
                <div className="grid grid-cols-5 gap-3 items-end">
                    {/* Nombre del Ejercicio */}
                    <div className="col-span-2">
                        <label htmlFor="ex-name" className="block text-xs font-medium text-gray-400 mb-1">Nombre Ejercicio</label>
                        <input
                            type="text"
                            id="ex-name"
                            value={exerciseName}
                            onChange={(e) => setExerciseName(e.target.value)}
                            placeholder="Press Banca"
                            className="w-full p-2 bg-gray-900 text-white border border-gray-600 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                        />
                    </div>
                    {/* Series */}
                    <div className="col-span-1">
                        <label htmlFor="ex-sets" className="block text-xs font-medium text-gray-400 mb-1">Series</label>
                        <input
                            type="number"
                            id="ex-sets"
                            value={sets}
                            onChange={(e) => setSets(parseInt(e.target.value) || 0)}
                            min="1"
                            className="w-full p-2 bg-gray-900 text-white border border-gray-600 rounded-lg focus:ring-blue-500 focus:border-blue-500 text-center"
                        />
                    </div>
                    {/* Repeticiones */}
                    <div className="col-span-1">
                        <label htmlFor="ex-reps" className="block text-xs font-medium text-gray-400 mb-1">Reps</label>
                        <input
                            type="number"
                            id="ex-reps"
                            value={reps}
                            onChange={(e) => setReps(parseInt(e.target.value) || 0)}
                            min="1"
                            className="w-full p-2 bg-gray-900 text-white border border-gray-600 rounded-lg focus:ring-blue-500 focus:border-blue-500 text-center"
                        />
                    </div>
                    {/* Botón Añadir */}
                    <button
                        onClick={handleAddExercise}
                        className="col-span-1 p-2 bg-green-600 text-white rounded-lg shadow-md hover:bg-green-700 transition duration-150 flex items-center justify-center font-semibold"
                        title="Añadir ejercicio a la lista temporal"
                    >
                        <Plus className="h-5 w-5 mr-1" />
                        Añadir
                    </button>
                </div>
            </div>

            {/* Botón Principal Guardar */}
            <button
                onClick={handleSaveRoutine}
                disabled={isSaving}
                className="w-full p-4 bg-blue-600 text-white rounded-xl shadow-lg hover:bg-blue-700 disabled:bg-blue-800 disabled:opacity-75 transition duration-200 font-bold text-lg flex items-center justify-center"
            >
                {isSaving ? (
                    <Loader2 className="animate-spin h-6 w-6 mr-2" />
                ) : (
                    <Save className="h-6 w-6 mr-2" />
                )}
                {currentRoutine && selectedRoutineId ? 'Guardar Cambios' : 'Guardar Nueva Rutina'}
            </button>
            <p className="text-xs text-gray-500 mt-3 text-center">
                **Esta sección gestiona la creación y el guardado de tus rutinas en Firestore (colección "routines").**
            </p>
        </div>
    );
};


// -------------------------------------------------------------------------------------
// AuthView (Vista de Login/Registro)
// -------------------------------------------------------------------------------------

const AuthView = () => {
    const { auth, setMessage } = useAppContext();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isRegister, setIsRegister] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    const handleAuth = async (action) => {
        setIsLoading(true);
        setMessage(null);
        try {
            if (action === 'register') {
                await createUserWithEmailAndPassword(auth, email, password);
                setMessage({ type: 'success', text: 'Registro exitoso. ¡Bienvenido!' });
            } else {
                await signInWithEmailAndPassword(auth, email, password);
                setMessage({ type: 'success', text: 'Inicio de sesión exitoso.' });
            }
        } catch (error) {
            console.error("Auth Error:", error);
            
            let errorMessage = 'Error de autenticación desconocido.';

            // CORRECCIÓN CRÍTICA: Mensajes explícitos para errores comunes, incluido el auth/operation-not-allowed
            if (error.code === 'auth/operation-not-allowed') {
                errorMessage = 'ERROR: El inicio de sesión por Email/Contraseña NO está habilitado en tu proyecto de Firebase. Por favor, habilítalo en la Consola (Authentication -> Sign-in method).';
            } else if (error.code === 'auth/email-already-in-use') {
                errorMessage = 'El email ya está en uso. Intenta Iniciar Sesión o usa otro correo.';
            } else if (error.code === 'auth/wrong-password' || error.code === 'auth/user-not-found' || error.code === 'auth/invalid-credential') {
                errorMessage = 'Credenciales inválidas. Verifica tu correo y contraseña.';
            } else if (error.code === 'auth/weak-password') {
                 errorMessage = 'La contraseña debe tener al menos 6 caracteres.';
            }
            
            setMessage({ type: 'error', text: errorMessage });
        } finally {
            setIsLoading(false);
        }
    };

    const handleAnonymousSignIn = async () => {
        setIsLoading(true);
        setMessage(null);
        try {
            await signInAnonymously(auth);
            setMessage({ type: 'success', text: 'Acceso an贸nimo exitoso.' });
        } catch (error) {
            console.error("Anonymous Sign-In Error:", error);
            setMessage({ type: 'error', text: 'Error al iniciar sesi贸n an贸nimamente.' });
        } finally {
            setIsLoading(false);
        }
    };


    return (
        <div className="w-full max-w-md p-8 bg-gray-800 rounded-xl shadow-2xl border border-gray-700">
            <h2 className="text-3xl font-extrabold text-white text-center mb-6">
                GymTrack Pro
            </h2>
            <p className="text-gray-400 text-center mb-8">
                {isRegister ? 'Crea tu cuenta' : 'Inicia Sesión'} o accede como invitado.
            </p>

            {/* Email Input */}
            <div className="mb-4">
                <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Correo Electrónico"
                    className="w-full p-3 bg-gray-900 text-white border border-gray-700 rounded-lg focus:ring-blue-500 focus:border-blue-500 shadow-inner"
                />
            </div>

            {/* Password Input */}
            <div className="mb-6">
                <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Contraseña"
                    className="w-full p-3 bg-gray-900 text-white border border-gray-700 rounded-lg focus:ring-blue-500 focus:border-blue-500 shadow-inner"
                />
            </div>

            {/* Main Auth Button */}
            <button
                onClick={() => handleAuth(isRegister ? 'register' : 'login')}
                disabled={isLoading || !email || !password}
                className="w-full p-3 mb-4 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-50 transition duration-150 flex items-center justify-center"
            >
                {isLoading ? (
                    <Loader2 className="animate-spin h-5 w-5 mr-2" />
                ) : (
                    isRegister ? 'Registrarse' : 'Iniciar Sesión'
                )}
            </button>

            {/* Toggle Register/Login */}
            <button
                onClick={() => setIsRegister(prev => !prev)}
                className="w-full text-sm text-blue-400 hover:text-blue-300 transition duration-150 mb-4"
            >
                {isRegister ? '¿Ya tienes cuenta? Inicia Sesión' : '¿No tienes cuenta? Regístrate'}
            </button>

            {/* Separator */}
            <div className="flex items-center my-4">
                <div className="flex-grow border-t border-gray-700"></div>
                <span className="flex-shrink mx-4 text-gray-500">O</span>
                <div className="flex-grow border-t border-gray-700"></div>
            </div>

            {/* Anonymous Sign-In Button */}
            <button
                onClick={handleAnonymousSignIn}
                disabled={isLoading}
                className="w-full p-3 bg-gray-600 text-white rounded-lg font-semibold hover:bg-gray-700 disabled:opacity-50 transition duration-150 flex items-center justify-center"
            >
                <User className="h-5 w-5 mr-2" />
                Acceder como Invitado
            </button>
        </div>
    );
};

// -------------------------------------------------------------------------------------
// AppProvider (Manejo de Estado Central)
// -------------------------------------------------------------------------------------

const AppProvider = ({ children }) => {
    const [userId, setUserId] = useState(null);
    const [isAuthReady, setIsAuthReady] = useState(false);
    const [currentPage, setCurrentPage] = useState('Rutina');
    const [routines, setRoutines] = useState([]);
    const [plannedSessions, setPlannedSessions] = useState([]); 
    const [completedWorkouts, setCompletedWorkouts] = useState([]); // Nuevo estado para logs de entrenamiento
    const [bodyWeightHistory, setBodyWeightHistory] = useState([]); // Nuevo estado para histórico de peso
    const [currentRoutine, setCurrentRoutine] = useState(null);
    const [message, setMessage] = useState(null);

    // Observador de estado de autenticación
    useEffect(() => {
        if (!auth) {
            setIsAuthReady(true);
            return;
        }

        if (initialAuthToken) {
            signInWithCustomToken(auth, initialAuthToken)
                .catch(error => console.error("Error al autenticar con token personalizado:", error));
        }

        const unsubscribe = onAuthStateChanged(auth, async (user) => {
            if (user) {
                setUserId(user.uid);
            } else {
                setUserId(null);
            }
            setIsAuthReady(true);
        });

        return () => {
            if (unsubscribe) unsubscribe();
        };

    }, []); 

    // Listener de Firestore para Rutinas
    useEffect(() => {
        if (!userId || !db || !isAuthReady) {
            setRoutines([]);
            setCurrentRoutine(null);
            return;
        }

        const routinesCollectionRef = collection(db, getPrivateCollectionPath(userId, 'routines'));
        const q = query(routinesCollectionRef);

        const unsubscribeSnapshot = onSnapshot(q, (snapshot) => {
            const fetchedRoutines = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data(),
            })).sort((a, b) => {
                const aTime = (a.updatedAt || a.timestamp)?.toMillis() || 0;
                const bTime = (b.updatedAt || b.timestamp)?.toMillis() || 0;
                return bTime - aTime;
            }); 

            setRoutines(fetchedRoutines);

            if (currentRoutine) {
                const updatedCurrent = fetchedRoutines.find(r => r.id === currentRoutine.id);
                if (updatedCurrent) {
                    setCurrentRoutine(updatedCurrent);
                } else {
                    setCurrentRoutine(fetchedRoutines.length > 0 ? fetchedRoutines[0] : null);
                }
            } else if (fetchedRoutines.length > 0) {
                setCurrentRoutine(fetchedRoutines[0]);
            }
        }, (error) => {
            console.error("Error fetching routines:", error);
            setMessage({ type: 'error', text: 'Error al cargar rutinas desde la base de datos.' });
        });

        return () => unsubscribeSnapshot();
    }, [userId, db, isAuthReady]); 

    // Listener de Firestore para Sesiones Planificadas
    useEffect(() => {
        if (!userId || !db || !isAuthReady) {
            setPlannedSessions([]);
            return;
        }

        const sessionsCollectionRef = collection(db, getPrivateCollectionPath(userId, 'plannedSessions'));
        const q = query(sessionsCollectionRef);

        const unsubscribeSnapshot = onSnapshot(q, (snapshot) => {
            const fetchedSessions = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data(),
            })); 
            setPlannedSessions(fetchedSessions);
        }, (error) => {
            console.error("Error fetching planned sessions:", error);
            setMessage({ type: 'error', text: 'Error al cargar planificaciones desde la base de datos.' });
        });

        return () => unsubscribeSnapshot();
    }, [userId, db, isAuthReady]); 

    // NUEVO Listener de Firestore para Logs de Entrenamientos Completados
    useEffect(() => {
        if (!userId || !db || !isAuthReady) {
            setCompletedWorkouts([]);
            return;
        }

        const logsCollectionRef = collection(db, getPrivateCollectionPath(userId, 'completedWorkouts'));
        // Query para ordenar por fecha descendente
        const q = query(logsCollectionRef); 

        const unsubscribeSnapshot = onSnapshot(q, (snapshot) => {
            const fetchedLogs = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data(),
                // Aseguramos que la fecha sea una cadena o un objeto Date para consistencia
                date: doc.data().timestamp ? doc.data().timestamp.toDate().toISOString() : new Date().toISOString()
            })).sort((a, b) => new Date(b.date) - new Date(a.date)); // Ordenar por fecha de log

            setCompletedWorkouts(fetchedLogs);
        }, (error) => {
            console.error("Error fetching completed workouts:", error);
            setMessage({ type: 'error', text: 'Error al cargar logs de entrenamiento.' });
        });

        return () => unsubscribeSnapshot();
    }, [userId, db, isAuthReady]);

    // NUEVO Listener de Firestore para Histórico de Peso Corporal
    useEffect(() => {
        if (!userId || !db || !isAuthReady) {
            setBodyWeightHistory([]);
            return;
        }

        const weightCollectionRef = collection(db, getPrivateCollectionPath(userId, 'bodyWeight'));
        const q = query(weightCollectionRef); 

        const unsubscribeSnapshot = onSnapshot(q, (snapshot) => {
            const fetchedLogs = snapshot.docs.map(doc => ({
                id: doc.id,
                weight: doc.data().weight,
                date: doc.data().timestamp ? doc.data().timestamp.toDate().toISOString() : new Date().toISOString()
            })).sort((a, b) => new Date(a.date) - new Date(b.date)); // Ordenar por fecha ascendente para el gráfico

            setBodyWeightHistory(fetchedLogs);
        }, (error) => {
            console.error("Error fetching body weight history:", error);
            setMessage({ type: 'error', text: 'Error al cargar historial de peso.' });
        });

        return () => unsubscribeSnapshot();
    }, [userId, db, isAuthReady]);
    
    // Manejo de acciones (simple Reducer-like dispatch)
    const dispatch = (action) => {
        switch (action.type) {
            case 'SET_PAGE':
                setCurrentPage(action.payload);
                break;
            case 'SET_CURRENT_ROUTINE':
                setCurrentRoutine(action.payload);
                break;
            default:
                break;
        }
    };

    // Funciones de gestión de Rutinas
    const saveRoutine = async (id, routineData) => {
        if (!userId || !db) {
            throw new Error('Base de datos no disponible o usuario no autenticado.');
        }

        const routineRef = id
            ? doc(db, getPrivateDocPath(userId, 'routines', id))
            : doc(collection(db, getPrivateCollectionPath(userId, 'routines')));

        await setDoc(routineRef, {
            ...routineData,
            updatedAt: serverTimestamp(), 
            createdAt: routineData.createdAt || serverTimestamp(), 
        }, { merge: true });

        return routineRef.id;
    };

    const deleteRoutine = async (id) => {
        if (!userId || !db) {
            throw new Error('Base de datos no disponible o usuario no autenticado.');
        }
        await deleteDoc(doc(db, getPrivateDocPath(userId, 'routines', id)));
    };
    
    // Funciones de gestión de Planificación
    const planRoutine = async (date, routineId, routineName) => {
        if (!userId || !db) {
            throw new Error('Base de datos no disponible o usuario no autenticado.');
        }

        const dateKey = date.toISOString().split('T')[0];
        
        // Creamos un ID basado en la fecha para asegurar que solo haya 1 planificación por día.
        const docId = dateKey; 
        const sessionRef = doc(db, getPrivateDocPath(userId, 'plannedSessions', docId));

        await setDoc(sessionRef, {
            date: dateKey,
            routineId: routineId,
            routineName: routineName,
            isCompleted: false, 
            timestamp: serverTimestamp(),
        }, { merge: true });
    };

    const deletePlannedSession = async (docId) => {
        if (!userId || !db) {
            throw new Error('Base de datos no disponible o usuario no autenticado.');
        }
        await deleteDoc(doc(db, getPrivateDocPath(userId, 'plannedSessions', docId)));
    };
    
    // NUEVA función para guardar el peso corporal
    const addBodyWeightLog = async (weight) => {
        if (!userId || !db) {
            throw new Error('Base de datos no disponible o usuario no autenticado.');
        }
        
        const todayKey = new Date().toISOString().split('T')[0];
        // Usamos la fecha como ID para sobrescribir el peso del día si se registra varias veces
        const weightRef = doc(db, getPrivateDocPath(userId, 'bodyWeight', todayKey)); 

        await setDoc(weightRef, {
            weight: weight,
            date: todayKey,
            timestamp: serverTimestamp(),
        }, { merge: true });
    };

    // Función para registrar entrenamiento completado (Placeholder)
    const completeWorkoutLog = async (routineData) => {
        if (!userId || !db) {
            throw new Error('Base de datos no disponible o usuario no autenticado.');
        }

        const logRef = doc(collection(db, getPrivateCollectionPath(userId, 'completedWorkouts')));
        
        await setDoc(logRef, {
            routineId: routineData.id,
            routineName: routineData.name,
            exercises: routineData.exercises, // Asumimos que esto contiene el detalle final de sets/reps
            date: new Date().toISOString().split('T')[0],
            timestamp: serverTimestamp(),
        });
    }

    const contextValue = {
        userId,
        isAuthReady,
        auth,
        db,
        currentPage,
        routines,
        plannedSessions, 
        completedWorkouts, // Añadido
        bodyWeightHistory, // Añadido
        currentRoutine,
        dispatch,
        saveRoutine,
        deleteRoutine,
        planRoutine, 
        deletePlannedSession, 
        addBodyWeightLog, // Añadido
        completeWorkoutLog, // Añadido
        message,
        setMessage,
    };

    return (
        <AppContext.Provider value={contextValue}>
            {children}
        </AppContext.Provider>
    );
};


// -------------------------------------------------------------------------------------
// MainApp (Contenedor principal y navegación)
// -------------------------------------------------------------------------------------

const MainApp = () => {
    const { userId, currentPage, dispatch, auth, message, setMessage } = useAppContext();

    const renderPage = () => {
        switch (currentPage) {
            case 'Rutina':
                return <RutinaPage />;
            case 'Calendario':
                return <CalendarPage />;
            case 'Evolucion':
                return <EvolucionPage />;
            case 'Perfil':
                return <ProfilePage />;
            default:
                return <RutinaPage />;
        }
    };
    
    const navPages = [
        { name: 'Rutina', icon: Dumbbell },
        { name: 'Calendario', icon: Calendar },
        { name: 'Evolucion', icon: Activity },
        { name: 'Perfil', icon: User },
    ];

    return (
        <div className="flex flex-col min-h-screen bg-gray-900 text-gray-100">
            {/* Header */}
            <header className="bg-gray-800 shadow-xl sticky top-0 z-20 border-b border-gray-700">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex justify-between items-center">
                    <h1 className="text-3xl font-extrabold text-blue-500">
                        GymTrack Pro
                    </h1>
                    
                    {/* Navegación */}
                    <nav className="flex items-center space-x-4">
                        {navPages.map(({ name, icon: Icon }) => (
                            <button
                                key={name}
                                onClick={() => dispatch({ type: 'SET_PAGE', payload: name })}
                                className={`
                                    p-2 rounded-lg font-medium text-lg flex items-center transition duration-150
                                    ${currentPage === name
                                        ? 'bg-blue-600 text-white shadow-lg'
                                        : 'text-gray-300 hover:bg-gray-700 hover:text-white'
                                    }
                                `}
                            >
                                <Icon className="h-5 w-5 mr-1" />
                                <span className="hidden sm:inline">{name}</span>
                            </button>
                        ))}
                    </nav>

                    <div className="flex items-center space-x-3">
                        <span className="text-sm text-gray-400 font-medium hidden sm:block">
                            {auth?.currentUser?.isAnonymous ? 'Invitado' : auth?.currentUser?.email || 'Autenticado'}
                        </span>
                        <button
                            onClick={() => dispatch({ type: 'SET_PAGE', payload: 'Perfil' })}
                            className="p-2 bg-gray-700 text-white rounded-full hover:bg-gray-600 transition duration-150 shadow-md"
                            title="Ir a Perfil"
                        >
                            <User className="h-5 w-5" />
                        </button>
                    </div>
                </div>
            </header>

            {/* Mensaje global (Toast) */}
            {message && (
                <div className={`fixed top-4 right-4 z-50 p-4 rounded-lg shadow-xl font-medium ${
                    message.type === 'error' ? 'bg-red-700 text-white' :
                    message.type === 'success' ? 'bg-green-600 text-white' :
                    'bg-blue-600 text-white'
                }`}>
                    <div className="flex justify-between items-center">
                        <span>{message.text}</span>
                        <button onClick={() => setMessage(null)} className="ml-4 text-white opacity-75 hover:opacity-100">
                            <X className="h-5 w-5" />
                        </button>
                    </div>
                </div>
            )}

            {/* Contenido Principal */}
            <main className="flex-grow p-4 sm:p-8">
                {renderPage()}
            </main>

            {/* Footer */}
            <footer className="p-3 text-center text-xs text-gray-500 border-t border-gray-800 mt-auto bg-gray-900">
                GymTrack Pro - Desarrollado con React y Firebase.
            </footer>
        </div>
    );
};

// -------------------------------------------------------------------------------------
// App (Componente Root)
// -------------------------------------------------------------------------------------

const App = () => {
    if (!firebaseConfig) {
        return (
            <div className="min-h-screen bg-gray-900 flex flex-col items-center justify-center p-8 text-white">
                <AlertTriangle className="h-16 w-16 text-red-500 mb-4" />
                <h2 className="text-2xl font-bold">Error de Configuración</h2>
                <p className="text-center text-gray-400 mt-2">No se encontró la configuración de Firebase.</p>
            </div>
        );
    }

    return (
        <AppProvider>
            <AppContent />
        </AppProvider>
    );
};

const AppContent = () => {
    const { userId, isAuthReady } = useAppContext();

    if (!isAuthReady) {
        return (
            <div className="min-h-screen bg-gray-900 flex flex-col items-center justify-center p-8">
                <Loader2 className="animate-spin h-16 w-16 text-blue-500 mb-4" />
                <p className="text-xl font-semibold text-white">Conectando a GymTrack Pro...</p>
                <p className="text-sm text-gray-400 mt-2">Verificando estado de la sesión...</p>
            </div>
        );
    }
    
    // Si no hay ID de usuario (después de un signOut o en el primer chequeo), mostramos la vista de autenticación.
    if (!userId) {
        return (
            <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
                <AuthView />
            </div>
        );
    }

    // Si hay ID de usuario y Auth está listo, mostramos la aplicación principal.
    return <MainApp />;
};

export default App;
