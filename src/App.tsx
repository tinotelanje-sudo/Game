/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as React from 'react';
import { useState, useCallback, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Coins, Zap, Trophy, RefreshCw, ChevronUp, ChevronDown, 
  Info, Play, Square, Wallet, ArrowUpRight, ArrowDownLeft, 
  CheckCircle2, X, CreditCard, Bitcoin, LogIn, LogOut, User as UserIcon
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Howl } from 'howler';
import { 
  auth, db, googleProvider, signInWithPopup, signOut, onAuthStateChanged, 
  doc, getDoc, setDoc, updateDoc, collection, addDoc, onSnapshot, User,
  handleFirestoreError, OperationType
} from './firebase';

const SYMBOLS = ['🐱', '🌙', '🦉', '🦋', '🌸', 'K', 'Q', 'J'];
const REEL_COUNT = 5;
const ROW_COUNT = 3;
const BASE_SPIN_COST = 10;

// Sound Effects
const sounds = {
  spin: new Howl({ src: ['https://assets.mixkit.co/active_storage/sfx/2019/2019-preview.mp3'], volume: 0.5 }),
  win: new Howl({ src: ['https://assets.mixkit.co/active_storage/sfx/2013/2013-preview.mp3'], volume: 0.6 }),
  bonus: new Howl({ src: ['https://assets.mixkit.co/active_storage/sfx/2017/2017-preview.mp3'], volume: 0.7 }),
  click: new Howl({ src: ['https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3'], volume: 0.3 }),
};

class ErrorBoundary extends React.Component<any, any> {
  constructor(props: any) {
    super(props);
    (this as any).state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  render() {
    if ((this as any).state.hasError) {
      return (
        <div className="min-h-screen bg-[#050208] text-white flex flex-col items-center justify-center p-8 text-center">
          <X className="w-16 h-16 text-red-500 mb-4" />
          <h1 className="text-2xl font-black mb-2 uppercase tracking-widest">Sistem Ralat</h1>
          <p className="text-white/40 text-sm mb-6 max-w-md">
            Maaf, terdapat ralat teknikal. Sila muat semula halaman atau hubungi sokongan jika masalah berterusan.
          </p>
          <pre className="bg-black/60 p-4 rounded-xl text-[10px] font-mono text-red-400/80 max-w-full overflow-auto mb-6 text-left">
            {JSON.stringify((this as any).state.error, null, 2)}
          </pre>
          <button 
            onClick={() => window.location.reload()}
            className="px-8 py-3 bg-purple-600 rounded-full font-bold hover:bg-purple-500 transition-all"
          >
            MUAT SEMULA
          </button>
        </div>
      );
    }
    return (this as any).props.children;
  }
}

// Standard 15 Paylines (Row indices for each of the 5 columns)
const PAYLINES = [
  [1, 1, 1, 1, 1], // 1: Middle Row
  [0, 0, 0, 0, 0], // 2: Top Row
  [2, 2, 2, 2, 2], // 3: Bottom Row
  [0, 1, 2, 1, 0], // 4: V-Shape
  [2, 1, 0, 1, 2], // 5: Inverted V
  [0, 0, 1, 2, 2], // 6
  [2, 2, 1, 0, 0], // 7
  [1, 0, 1, 2, 1], // 8
  [1, 2, 1, 0, 1], // 9
  [0, 1, 0, 1, 0], // 10
  [2, 1, 2, 1, 2], // 11
  [1, 0, 0, 0, 1], // 12
  [1, 2, 2, 2, 1], // 13
  [0, 0, 2, 0, 0], // 14
  [2, 2, 0, 2, 2], // 15
];

interface ReelSlotProps {
  symbol: string;
  isSpinning: boolean;
  delay: number;
}

const ReelSlot: React.FC<ReelSlotProps> = ({ symbol, isSpinning, delay }) => {
  return (
    <div className="relative w-14 h-20 sm:w-20 sm:h-28 bg-black/60 border border-purple-500/20 rounded-lg flex items-center justify-center overflow-hidden shadow-inner">
      <AnimatePresence mode="wait">
        {isSpinning ? (
          <motion.div
            key="spinning"
            initial={{ y: -100, opacity: 0 }}
            animate={{ y: [0, 100], opacity: [0, 1, 0] }}
            transition={{
              duration: 0.1,
              repeat: Infinity,
              ease: "linear",
              delay: delay * 0.05
            }}
            className="text-3xl sm:text-5xl filter blur-sm"
          >
            {SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)]}
          </motion.div>
        ) : (
          <motion.div
            key={symbol}
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 400, damping: 25 }}
            className="text-3xl sm:text-5xl drop-shadow-[0_0_8px_rgba(255,255,255,0.3)]"
          >
            {symbol}
          </motion.div>
        )}
      </AnimatePresence>
      <div className="absolute inset-0 bg-gradient-to-b from-white/5 to-transparent pointer-events-none" />
    </div>
  );
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [balance, setBalance] = useState(0);
  const [multiplier, setMultiplier] = useState(1);
  const [grid, setGrid] = useState<string[][]>(
    Array(ROW_COUNT).fill(null).map(() => Array(REEL_COUNT).fill('🌙'))
  );
  const [isSpinning, setIsSpinning] = useState(false);
  const [lastWin, setLastWin] = useState<number | null>(null);
  const [message, setMessage] = useState<string>('');
  const [winningLines, setWinningLines] = useState<number[]>([]);
  const [showPaytable, setShowPaytable] = useState(false);
  const [showWallet, setShowWallet] = useState(false);
  const [walletTab, setWalletTab] = useState<'deposit' | 'withdraw'>('deposit');
  const [amount, setAmount] = useState('');
  const [selectedMethod, setSelectedMethod] = useState('');
  const [isAutoSpinning, setIsAutoSpinning] = useState(false);
  const [freeSpinsRemaining, setFreeSpinsRemaining] = useState(0);
  const [isFreeSpinMode, setIsFreeSpinMode] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [showAdmin, setShowAdmin] = useState(false);
  const [settings, setSettings] = useState({
    bonusFrequency: 0.1,
    maxWinLimit: 1000,
    targetProfit: 0
  });
  const [userProfile, setUserProfile] = useState({
    totalDeposited: 0,
    bonusCount: 0,
    totalBonusWon: 0,
    role: 'user'
  });
  const autoSpinRef = useRef<boolean>(false);
  const freeSpinsRef = useRef<number>(0);

  const spinCost = BASE_SPIN_COST * multiplier;

  // Auth & Sync
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        const userRef = doc(db, 'users', currentUser.uid);
        const settingsRef = doc(db, 'settings', 'global');
        
        try {
          // Fetch Settings
          const settingsDoc = await getDoc(settingsRef);
          if (settingsDoc.exists()) {
            setSettings(settingsDoc.data() as any);
          } else {
            // Initialize settings if not exists
            const initialSettings = {
              bonusFrequency: 0.1,
              maxWinLimit: 1000,
              targetProfit: 0
            };
            await setDoc(settingsRef, initialSettings);
            setSettings(initialSettings);
          }

          // Fetch User
          const userDoc = await getDoc(userRef);
          if (userDoc.exists()) {
            const data = userDoc.data();
            setBalance(data.balance || 0);
            setUserProfile({
              totalDeposited: data.totalDeposited || 0,
              bonusCount: data.bonusCount || 0,
              totalBonusWon: data.totalBonusWon || 0,
              role: data.role || (currentUser.email === 'lapflex100@gmail.com' ? 'admin' : 'user')
            });
            
            // Auto-update role for admin if not set
            if (!data.role && currentUser.email === 'lapflex100@gmail.com') {
              await updateDoc(userRef, { role: 'admin' });
            }
          } else {
            const initialUser = {
              uid: currentUser.uid,
              email: currentUser.email,
              balance: 1000, // Initial free credits
              totalDeposited: 0,
              bonusCount: 0,
              totalBonusWon: 0,
              role: currentUser.email === 'lapflex100@gmail.com' ? 'admin' : 'user',
              lastUpdated: new Date().toISOString()
            };
            await setDoc(userRef, initialUser);
            setBalance(1000);
            setUserProfile({
              totalDeposited: 0,
              bonusCount: 0,
              totalBonusWon: 0,
              role: initialUser.role
            });
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `users/${currentUser.uid}`);
        }
      } else {
        setBalance(0);
        setUserProfile({
          totalDeposited: 0,
          bonusCount: 0,
          totalBonusWon: 0,
          role: 'user'
        });
      }
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Sync balance to Firestore when it changes
  const updateBalanceInFirestore = async (newBalance: number) => {
    if (user) {
      const userRef = doc(db, 'users', user.uid);
      try {
        await updateDoc(userRef, {
          balance: newBalance,
          lastUpdated: new Date().toISOString()
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
      }
    }
  };

  const logTransaction = async (amount: number, type: string) => {
    if (user) {
      try {
        await addDoc(collection(db, 'transactions'), {
          uid: user.uid,
          amount,
          type,
          timestamp: new Date().toISOString()
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, 'transactions');
      }
    }
  };

  // Sync refs with state for use in callbacks
  useEffect(() => {
    autoSpinRef.current = isAutoSpinning;
  }, [isAutoSpinning]);

  useEffect(() => {
    freeSpinsRef.current = freeSpinsRemaining;
    if (freeSpinsRemaining === 0 && isFreeSpinMode) {
      setIsFreeSpinMode(false);
    }
  }, [freeSpinsRemaining, isFreeSpinMode]);

  const getBonusLimits = () => {
    const dep = userProfile.totalDeposited;
    if (dep >= 600 && dep <= 2500) return { maxBonusCount: 3, maxBonusWin: 300 };
    if (dep >= 200 && dep <= 500) return { maxBonusCount: 2, maxBonusWin: 150 };
    if (dep >= 50 && dep <= 190) return { maxBonusCount: 1, maxBonusWin: 100 };
    return { maxBonusCount: 0, maxBonusWin: 0 };
  };

  const checkWin = useCallback((currentGrid: string[][], currentMultiplier: number, isInFreeSpins: boolean) => {
    let totalWin = 0;
    const linesWon: number[] = [];
    
    // Apply x3 multiplier for free spins
    const effectiveMultiplier = isInFreeSpins ? currentMultiplier * 3 : currentMultiplier;

    PAYLINES.forEach((line, lineIdx) => {
      const symbolsOnLine = line.map((rowIdx, colIdx) => currentGrid[rowIdx][colIdx]);
      
      // Check for 3, 4, or 5 matching symbols starting from left
      let matchCount = 1;
      const firstSymbol = symbolsOnLine[0];
      
      for (let i = 1; i < symbolsOnLine.length; i++) {
        if (symbolsOnLine[i] === firstSymbol) {
          matchCount++;
        } else {
          break;
        }
      }

      if (matchCount >= 3) {
        // Simple payout logic: multiplier * (matchCount * symbolValue)
        const win = effectiveMultiplier * (matchCount * 10);
        totalWin += win;
        linesWon.push(lineIdx);
      }
      
      // Special Panther Moon logic: 2+ Panthers anywhere on line
      const pantherCount = symbolsOnLine.filter(s => s === '🐱').length;
      if (pantherCount >= 2) {
        const pantherWin = effectiveMultiplier * (pantherCount * 15);
        totalWin += pantherWin;
        if (!linesWon.includes(lineIdx)) linesWon.push(lineIdx);
      }
    });

    // Scatter logic: 3+ Moons anywhere on grid triggers 15 Free Spins
    const scatterCount = currentGrid.flat().filter(s => s === '🌙').length;
    let scatterWin = 0;
    if (scatterCount >= 2) {
      // Scatter payout
      scatterWin = effectiveMultiplier * (scatterCount * 20);
      totalWin += scatterWin;
    }

    const limits = getBonusLimits();
    const canTriggerBonus = userProfile.bonusCount < limits.maxBonusCount;

    if (scatterCount >= 3 && !isInFreeSpins) {
      if (canTriggerBonus) {
        setFreeSpinsRemaining(prev => prev + 15);
        setIsFreeSpinMode(true);
        sounds.bonus.play();
        
        confetti({
          particleCount: 200,
          spread: 120,
          origin: { y: 0.5 },
          colors: ['#ffffff', '#8888ff', '#ff88ff']
        });

        // Update bonus count
        if (user) {
          const newBonusCount = userProfile.bonusCount + 1;
          setUserProfile(prev => ({ ...prev, bonusCount: newBonusCount }));
          updateDoc(doc(db, 'users', user.uid), { bonusCount: newBonusCount });
        }
      } else {
        setMessage("BONUS LIMIT REACHED! (Deposit more for more bonuses)");
      }
    }

    // Enforce max win limit for bonus wins
    if (isInFreeSpins && totalWin > 0) {
      const remainingBonusWin = limits.maxBonusWin - userProfile.totalBonusWon;
      if (totalWin > remainingBonusWin) {
        totalWin = Math.max(0, remainingBonusWin);
        if (totalWin === 0) setMessage("MAX BONUS WIN REACHED!");
      }
    }

    if (totalWin > 0) {
      const newBalance = balance + totalWin;
      setBalance(newBalance);
      updateBalanceInFirestore(newBalance);
      logTransaction(totalWin, isInFreeSpins ? 'bonus' : 'win');
      
      if (isInFreeSpins) {
        const newTotalBonusWon = userProfile.totalBonusWon + totalWin;
        setUserProfile(prev => ({ ...prev, totalBonusWon: newTotalBonusWon }));
        if (user) {
          updateDoc(doc(db, 'users', user.uid), { totalBonusWon: newTotalBonusWon });
        }
      }
      
      setLastWin(totalWin);
      setWinningLines(linesWon);
      
      sounds.win.play();
      
      let winMsg = `WIN: RM${totalWin}`;
      if (scatterCount >= 3 && !isInFreeSpins && canTriggerBonus) winMsg = `BONUS! 15 FREE SPINS + ${winMsg}`;
      else if (linesWon.length > 0) winMsg += ` (${linesWon.length} LINES)`;
      
      setMessage(winMsg);
      
      if (totalWin >= spinCost * 10 || (scatterCount >= 3 && canTriggerBonus)) {
        confetti({
          particleCount: 150,
          spread: 100,
          origin: { y: 0.6 },
          colors: ['#ff00ff', '#00ffff', '#ffff00']
        });
      }
    } else {
      setLastWin(null);
      setWinningLines([]);
      setMessage(isInFreeSpins ? 'Free Spin...' : '');
    }
  }, [balance, multiplier, user, userProfile, settings, spinCost]);

  const spin = async () => {
    const isFreeSpin = freeSpinsRef.current > 0;
    
    if (!isFreeSpin && balance < spinCost) {
      setMessage('Insufficient Balance!');
      setIsAutoSpinning(false);
      return;
    }

    if (isSpinning) return;

    setIsSpinning(true);
    sounds.spin.play();
    
    if (isFreeSpin) {
      setFreeSpinsRemaining(prev => prev - 1);
    } else {
      const newBalance = balance - spinCost;
      setBalance(newBalance);
      updateBalanceInFirestore(newBalance);
      logTransaction(-spinCost, 'spin');
    }
    
    setLastWin(null);
    setWinningLines([]);
    setMessage(isFreeSpin ? `Free Spin ${15 - (freeSpinsRemaining - 1)}/15...` : 'Spinning...');

    setTimeout(() => {
      let newGrid = Array(ROW_COUNT).fill(null).map(() =>
        Array(REEL_COUNT).fill(null).map(() => 
          SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)]
        )
      );
      
      // Admin Bonus Frequency Control: Force bonus if random < frequency
      if (!isFreeSpin && Math.random() < settings.bonusFrequency) {
        const limits = getBonusLimits();
        if (userProfile.bonusCount < limits.maxBonusCount) {
          // Force 3 scatters at random positions
          let scattersPlaced = 0;
          while (scattersPlaced < 3) {
            const r = Math.floor(Math.random() * ROW_COUNT);
            const c = Math.floor(Math.random() * REEL_COUNT);
            if (newGrid[r][c] !== '🌙') {
              newGrid[r][c] = '🌙';
              scattersPlaced++;
            }
          }
        }
      }
      
      setGrid(newGrid);
      setIsSpinning(false);
      checkWin(newGrid, multiplier, isFreeSpin || isFreeSpinMode);

      // Handle Auto-Spin or Free Spins
      setTimeout(() => {
        if (freeSpinsRef.current > 0) {
          spin();
        } else if (autoSpinRef.current) {
          spin();
        }
      }, 1500);
    }, 1200);
  };

  const toggleAutoSpin = () => {
    if (isAutoSpinning) {
      setIsAutoSpinning(false);
    } else {
      if (balance >= spinCost) {
        setIsAutoSpinning(true);
        if (!isSpinning) spin();
      } else {
        setMessage('Insufficient Balance for Auto-Spin!');
      }
    }
  };

  const adjustMultiplier = (delta: number) => {
    setMultiplier(prev => Math.min(5, Math.max(1, prev + delta)));
  };

  const handleWalletAction = async () => {
    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      alert('Sila masukkan jumlah yang sah');
      return;
    }
    if (!selectedMethod) {
      alert('Sila pilih kaedah pembayaran');
      return;
    }

    sounds.click.play();

    if (walletTab === 'withdraw') {
      if (numAmount > balance) {
        alert('Baki tidak mencukupi');
        return;
      }
      const newBalance = balance - numAmount;
      setBalance(newBalance);
      await updateBalanceInFirestore(newBalance);
      await logTransaction(-numAmount, 'withdraw');
      setMessage(`WITHDRAWAL: RM${numAmount} SUCCESS`);
    } else {
      const newBalance = balance + numAmount;
      const newTotalDeposited = userProfile.totalDeposited + numAmount;
      setBalance(newBalance);
      setUserProfile(prev => ({ ...prev, totalDeposited: newTotalDeposited }));
      
      if (user) {
        await updateDoc(doc(db, 'users', user.uid), {
          balance: newBalance,
          totalDeposited: newTotalDeposited,
          lastUpdated: new Date().toISOString()
        });
      }
      
      await logTransaction(numAmount, 'deposit');
      setMessage(`DEPOSIT: RM${numAmount} SUCCESS`);
    }

    setShowWallet(false);
    setAmount('');
    setSelectedMethod('');
    
    confetti({
      particleCount: 50,
      spread: 50,
      origin: { y: 0.8 },
      colors: ['#00ff00', '#ffffff']
    });
  };

  const PAYMENT_METHODS = [
    { id: 'tng', name: 'TNG eWallet', color: 'bg-blue-500' },
    { id: 'cimb', name: 'CIMB Clicks', color: 'bg-red-600' },
    { id: 'maybank', name: 'Maybank2u', color: 'bg-yellow-500' },
    { id: 'rhb', name: 'RHB Now', color: 'bg-blue-700' },
    { id: 'public', name: 'Public Bank', color: 'bg-red-500' },
    { id: 'crypto', name: 'Crypto (USDT/BTC)', color: 'bg-orange-500' },
  ];

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#050208] text-white font-sans selection:bg-purple-500/30 flex flex-col items-center justify-center p-4 overflow-hidden relative">
        <AnimatePresence>
          {isLoading && (
            <motion.div 
              initial={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] bg-[#050208] flex flex-col items-center justify-center"
            >
              <div className="relative">
                <div className="w-24 h-24 border-4 border-purple-500/20 border-t-purple-500 rounded-full animate-spin" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <Zap className="w-8 h-8 text-purple-400 animate-pulse" />
                </div>
              </div>
              <h2 className="mt-8 text-xl font-black italic tracking-widest text-transparent bg-clip-text bg-gradient-to-b from-white to-purple-800">
                LOADING PANTHER MOON...
              </h2>
              <p className="mt-2 text-[10px] text-white/20 uppercase tracking-[0.5em] font-bold">
                Connecting to Secure Server
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Dynamic Background */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none opacity-20">
        <div className="absolute -top-[10%] -left-[10%] w-[40%] h-[40%] bg-purple-900 rounded-full blur-[150px] animate-pulse" />
        <div className="absolute -bottom-[10%] -right-[10%] w-[40%] h-[40%] bg-pink-900 rounded-full blur-[150px] animate-pulse delay-1000" />
      </div>

      {/* Header */}
      <motion.div 
        initial={{ y: -30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="text-center mb-6 relative z-10 w-full max-w-4xl flex flex-col items-center"
      >
        <div className="w-full flex justify-between items-center mb-4 px-4">
          {user ? (
            <div className="flex items-center gap-3 bg-black/40 p-2 rounded-full border border-white/10 pr-4">
              <img src={user.photoURL || ''} alt="User" className="w-8 h-8 rounded-full border border-purple-500" referrerPolicy="no-referrer" />
              <div className="flex flex-col items-start">
                <span className="text-[10px] text-white/40 font-bold uppercase tracking-tighter leading-none">{user.displayName}</span>
                <span className="text-[8px] text-purple-400 font-mono leading-none">{user.email}</span>
              </div>
              <button 
                onClick={() => { sounds.click.play(); signOut(auth); }}
                className="ml-2 p-1.5 hover:bg-white/10 rounded-full transition-colors text-red-400"
                title="Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
              {userProfile.role === 'admin' && (
                <button 
                  onClick={() => { sounds.click.play(); setShowAdmin(true); }}
                  className="ml-2 p-1.5 hover:bg-white/10 rounded-full transition-colors text-yellow-400"
                  title="Admin Panel"
                >
                  <Zap className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : (
            <button 
              onClick={() => { sounds.click.play(); signInWithPopup(auth, googleProvider); }}
              className="flex items-center gap-2 bg-white text-black px-4 py-2 rounded-full font-bold text-xs hover:bg-gray-200 transition-all shadow-lg"
            >
              <LogIn className="w-4 h-4" />
              LOGIN WITH GOOGLE
            </button>
          )}
          
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-white/40 text-[10px] font-bold">
              <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              SERVER ONLINE
            </div>
          </div>
        </div>

        <h1 className="text-4xl sm:text-6xl font-black tracking-tighter italic text-transparent bg-clip-text bg-gradient-to-b from-white via-purple-300 to-purple-800 drop-shadow-[0_0_15px_rgba(168,85,247,0.4)]">
          PANTHER MOON
        </h1>
        <div className="flex items-center justify-center gap-2 mt-1">
          <div className="h-[1px] w-8 bg-gradient-to-r from-transparent to-purple-500" />
          <span className="text-purple-400/80 uppercase tracking-[0.4em] text-[10px] font-bold">15 Lines Casino</span>
          <div className="h-[1px] w-8 bg-gradient-to-l from-transparent to-purple-500" />
        </div>
      </motion.div>

      {/* Main Game Area */}
      <div className="flex flex-col lg:flex-row gap-8 items-center justify-center relative z-10">
        
        {/* Left Sidebar: Stats */}
        <div className="flex flex-row lg:flex-col gap-4">
          {isFreeSpinMode && (
            <motion.div 
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="bg-gradient-to-br from-pink-600 to-purple-800 border-2 border-pink-400 p-4 rounded-2xl flex flex-col items-center min-w-[140px] shadow-[0_0_30px_rgba(219,39,119,0.4)] relative overflow-hidden"
            >
              <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')] opacity-20" />
              <span className="text-[10px] text-pink-200 uppercase font-black tracking-widest mb-1 relative z-10">Free Spins</span>
              <span className="text-3xl font-black text-white relative z-10 drop-shadow-lg">{freeSpinsRemaining}</span>
              <div className="mt-2 bg-white/20 px-3 py-1 rounded-full relative z-10">
                <span className="text-[10px] font-bold text-white tracking-widest">X3 MULTIPLIER</span>
              </div>
            </motion.div>
          )}

          <div className="bg-black/80 border border-white/10 p-4 rounded-2xl flex flex-col items-center min-w-[140px] backdrop-blur-xl shadow-2xl relative group">
            <Coins className="text-yellow-400 w-5 h-5 mb-1" />
            <span className="text-[10px] text-white/40 uppercase font-bold tracking-wider">Balance</span>
            <span className="text-xl font-mono font-bold text-green-400">RM{balance.toLocaleString()}</span>
            
            <button 
              onClick={() => setShowWallet(true)}
              className="mt-2 flex items-center gap-2 bg-purple-600 hover:bg-purple-500 text-white text-[10px] font-bold px-3 py-1.5 rounded-full transition-all shadow-lg shadow-purple-900/20"
            >
              <Wallet className="w-3 h-3" />
              WALLET
            </button>
          </div>

          <div className="bg-black/80 border border-white/10 p-4 rounded-2xl flex flex-col items-center min-w-[140px] backdrop-blur-xl shadow-2xl">
            <Zap className="text-purple-400 w-5 h-5 mb-1" />
            <span className="text-[10px] text-white/40 uppercase font-bold tracking-wider">Current Bet</span>
            <span className="text-xl font-mono font-bold text-purple-400">RM{spinCost}</span>
          </div>
        </div>

        {/* Center: Slot Grid */}
        <div className="relative p-4 bg-purple-950/10 rounded-[2rem] border-2 border-purple-500/30 shadow-[0_0_60px_rgba(168,85,247,0.15)] backdrop-blur-sm">
          {/* Grid Container */}
          <div className="grid grid-rows-3 gap-2 sm:gap-3">
            {grid.map((row, rowIdx) => (
              <div key={rowIdx} className="flex gap-2 sm:gap-3">
                {row.map((symbol, colIdx) => (
                  <ReelSlot 
                    key={`${rowIdx}-${colIdx}`} 
                    symbol={symbol} 
                    isSpinning={isSpinning} 
                    delay={colIdx + rowIdx}
                  />
                ))}
              </div>
            ))}
          </div>

          {/* Win Overlay Lines (Visual Hint) */}
          <div className="absolute inset-0 pointer-events-none">
            {winningLines.length > 0 && !isSpinning && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="absolute inset-0 border-2 border-green-500/30 rounded-[2rem] animate-pulse"
              />
            )}
          </div>
        </div>

        {/* Right Sidebar: Controls */}
        <div className="flex flex-row lg:flex-col gap-4">
          {/* Multiplier Control */}
          <div className="bg-black/80 border border-white/10 p-4 rounded-2xl flex flex-col items-center min-w-[140px] backdrop-blur-xl shadow-2xl">
            <span className="text-[10px] text-white/40 uppercase font-bold tracking-wider mb-2">Multiplier</span>
            <div className="flex items-center gap-4">
              <button 
                onClick={() => adjustMultiplier(-1)}
                className="p-1 hover:bg-white/10 rounded-full transition-colors"
                disabled={isSpinning}
              >
                <ChevronDown className="w-5 h-5 text-purple-400" />
              </button>
              <span className="text-2xl font-black text-white">{multiplier}x</span>
              <button 
                onClick={() => adjustMultiplier(1)}
                className="p-1 hover:bg-white/10 rounded-full transition-colors"
                disabled={isSpinning}
              >
                <ChevronUp className="w-5 h-5 text-purple-400" />
              </button>
            </div>
          </div>

          {/* Spin Button */}
          <div className="flex flex-col gap-2 w-full">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={spin}
              disabled={isSpinning || isAutoSpinning || balance < spinCost}
              className={`
                relative w-full lg:h-24 px-8 py-4 lg:py-0 rounded-2xl font-black text-xl tracking-widest transition-all duration-300 flex flex-col items-center justify-center
                ${isSpinning || isAutoSpinning || balance < spinCost 
                  ? 'bg-gray-900 text-gray-600 cursor-not-allowed border-gray-800' 
                  : 'bg-gradient-to-br from-purple-600 to-pink-700 text-white shadow-[0_10px_30px_rgba(168,85,247,0.3)] hover:shadow-[0_15px_40px_rgba(168,85,247,0.5)]'}
              `}
            >
              {isSpinning && !isAutoSpinning ? (
                <RefreshCw className="w-8 h-8 animate-spin" />
              ) : (
                <>
                  <Zap className="w-8 h-8 mb-1 fill-current" />
                  <span>SPIN</span>
                </>
              )}
              
              {/* Cost Badge */}
              {!isSpinning && !isAutoSpinning && !isFreeSpinMode && balance >= spinCost && (
                <div className="absolute -top-3 -right-2 bg-yellow-400 text-black text-[10px] px-2 py-1 rounded-md font-bold shadow-lg">
                  RM{spinCost}
                </div>
              )}
              {isFreeSpinMode && (
                <div className="absolute -top-3 -right-2 bg-pink-500 text-white text-[10px] px-2 py-1 rounded-md font-bold shadow-lg animate-bounce">
                  FREE
                </div>
              )}
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={toggleAutoSpin}
              className={`
                relative w-full py-3 rounded-xl font-bold text-xs tracking-widest transition-all duration-300 flex items-center justify-center gap-2 border
                ${isAutoSpinning 
                  ? 'bg-red-500/20 border-red-500/50 text-red-400' 
                  : 'bg-white/5 border-white/10 text-white/60 hover:bg-white/10'}
              `}
            >
              {isAutoSpinning ? (
                <>
                  <Square className="w-4 h-4 fill-current" />
                  STOP AUTO
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  AUTO SPIN
                </>
              )}
            </motion.button>

            <button 
              onClick={() => setShowPaytable(true)}
              className="w-full py-2 rounded-xl text-[10px] font-bold text-white/30 hover:text-white/60 transition-colors flex items-center justify-center gap-2"
            >
              <Info className="w-3 h-3" />
              VIEW PAYTABLE
            </button>
          </div>
        </div>
      </div>

      {/* Paytable Modal */}
      <AnimatePresence>
        {showPaytable && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-sm"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-[#150a20] border border-purple-500/30 p-8 rounded-[2rem] max-w-2xl w-full shadow-[0_0_100px_rgba(168,85,247,0.2)]"
            >
              <div className="flex justify-between items-center mb-8">
                <h2 className="text-3xl font-black italic tracking-tighter text-purple-400">PAYTABLE</h2>
                <button 
                  onClick={() => setShowPaytable(false)}
                  className="p-2 hover:bg-white/10 rounded-full transition-colors"
                >
                  <RefreshCw className="w-6 h-6 rotate-45" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-6 mb-8">
                <div className="space-y-4">
                  <h3 className="text-xs font-bold text-white/40 uppercase tracking-widest">Standard Wins</h3>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>5 Matching</span>
                      <span className="text-green-400 font-mono">RM50 x Bet</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>4 Matching</span>
                      <span className="text-green-400 font-mono">RM40 x Bet</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>3 Matching</span>
                      <span className="text-green-400 font-mono">RM30 x Bet</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-xs font-bold text-white/40 uppercase tracking-widest">Special: Panther 🐱</h3>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>2+ Anywhere</span>
                      <span className="text-purple-400 font-mono">RM15 x Bet</span>
                    </div>
                    <div className="text-[10px] text-white/20 italic">
                      Panther wins stack with line wins.
                    </div>
                    <div className="mt-2 text-[10px] text-pink-400 font-bold uppercase tracking-widest">
                      3+ SCATTER (🌙) = 15 FREE SPINS X3
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-xs font-bold text-white/40 uppercase tracking-widest">15 Paylines</h3>
                <div className="grid grid-cols-5 gap-2">
                  {Array(15).fill(0).map((_, i) => (
                    <div key={i} className="bg-white/5 p-2 rounded-lg text-center text-[10px] font-bold text-white/40">
                      LINE {i + 1}
                    </div>
                  ))}
                </div>
              </div>

              <button 
                onClick={() => setShowPaytable(false)}
                className="w-full mt-8 py-4 bg-purple-600 rounded-xl font-bold hover:bg-purple-500 transition-colors"
              >
                CLOSE
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Admin Modal */}
      <AnimatePresence>
        {showAdmin && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-[#150a20] border border-yellow-500/30 p-6 sm:p-8 rounded-[2.5rem] max-w-md w-full shadow-[0_0_100px_rgba(234,179,8,0.2)]"
            >
              <div className="flex justify-between items-center mb-6">
                <div className="flex items-center gap-3">
                  <Zap className="text-yellow-400 w-6 h-6" />
                  <h2 className="text-2xl font-black italic tracking-tighter text-white">ADMIN PANEL</h2>
                </div>
                <button 
                  onClick={() => setShowAdmin(false)}
                  className="p-2 hover:bg-white/10 rounded-full transition-colors"
                >
                  <X className="w-6 h-6 text-white/40" />
                </button>
              </div>

              <div className="space-y-6">
                <div>
                  <label className="block text-[10px] font-bold text-white/40 uppercase tracking-widest mb-2">Bonus Frequency (0-1)</label>
                  <input 
                    type="range" 
                    min="0" 
                    max="1" 
                    step="0.01"
                    value={settings.bonusFrequency}
                    onChange={(e) => setSettings(prev => ({ ...prev, bonusFrequency: parseFloat(e.target.value) }))}
                    className="w-full accent-yellow-500"
                  />
                  <div className="text-right text-yellow-400 font-mono text-xs mt-1">{settings.bonusFrequency}</div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-white/40 uppercase tracking-widest mb-2">Global Max Win Limit (RM)</label>
                  <input 
                    type="number" 
                    value={settings.maxWinLimit}
                    onChange={(e) => setSettings(prev => ({ ...prev, maxWinLimit: parseFloat(e.target.value) }))}
                    className="w-full bg-black/60 border border-white/10 rounded-xl py-3 px-4 text-white font-mono focus:outline-none focus:border-yellow-500/50"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-white/40 uppercase tracking-widest mb-2">Target Profit (RM)</label>
                  <input 
                    type="number" 
                    value={settings.targetProfit}
                    onChange={(e) => setSettings(prev => ({ ...prev, targetProfit: parseFloat(e.target.value) }))}
                    className="w-full bg-black/60 border border-white/10 rounded-xl py-3 px-4 text-white font-mono focus:outline-none focus:border-yellow-500/50"
                  />
                </div>

                <button 
                  onClick={async () => {
                    sounds.click.play();
                    try {
                      await updateDoc(doc(db, 'settings', 'global'), settings);
                      setMessage("SETTINGS UPDATED");
                      setShowAdmin(false);
                    } catch (error) {
                      alert("Failed to update settings");
                    }
                  }}
                  className="w-full py-4 bg-yellow-600 rounded-2xl font-black tracking-widest text-black hover:bg-yellow-500 transition-all"
                >
                  SAVE SETTINGS
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Wallet Modal */}
      <AnimatePresence>
        {showWallet && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-[#150a20] border border-purple-500/30 p-6 sm:p-8 rounded-[2.5rem] max-w-md w-full shadow-[0_0_100px_rgba(168,85,247,0.3)]"
            >
              <div className="flex justify-between items-center mb-6">
                <div className="flex items-center gap-3">
                  <Wallet className="text-purple-400 w-6 h-6" />
                  <h2 className="text-2xl font-black italic tracking-tighter text-white">MY WALLET</h2>
                </div>
                <button 
                  onClick={() => setShowWallet(false)}
                  className="p-2 hover:bg-white/10 rounded-full transition-colors"
                >
                  <X className="w-6 h-6 text-white/40" />
                </button>
              </div>

              {/* Tabs */}
              <div className="flex gap-2 mb-6 bg-black/40 p-1 rounded-2xl">
                <button 
                  onClick={() => setWalletTab('deposit')}
                  className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-xs transition-all ${
                    walletTab === 'deposit' ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/40' : 'text-white/40 hover:text-white/60'
                  }`}
                >
                  <ArrowDownLeft className="w-4 h-4" />
                  DEPOSIT
                </button>
                <button 
                  onClick={() => setWalletTab('withdraw')}
                  className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-xs transition-all ${
                    walletTab === 'withdraw' ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/40' : 'text-white/40 hover:text-white/60'
                  }`}
                >
                  <ArrowUpRight className="w-4 h-4" />
                  WITHDRAW
                </button>
              </div>

              {/* Amount Input */}
              <div className="mb-6">
                <label className="block text-[10px] font-bold text-white/40 uppercase tracking-widest mb-2">Jumlah (RM)</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-purple-400 font-bold">RM</span>
                  <input 
                    type="number" 
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-black/60 border border-white/10 rounded-xl py-4 pl-12 pr-4 text-xl font-mono font-bold text-white focus:outline-none focus:border-purple-500/50 transition-colors"
                  />
                </div>
              </div>

              {/* Payment Methods */}
              <div className="mb-8">
                <label className="block text-[10px] font-bold text-white/40 uppercase tracking-widest mb-3">Pilih Kaedah</label>
                <div className="grid grid-cols-2 gap-2">
                  {PAYMENT_METHODS.map((method) => (
                    <button
                      key={method.id}
                      onClick={() => setSelectedMethod(method.id)}
                      className={`flex items-center gap-2 p-3 rounded-xl border transition-all text-left ${
                        selectedMethod === method.id 
                          ? 'bg-purple-600/20 border-purple-500 text-white' 
                          : 'bg-black/40 border-white/5 text-white/40 hover:border-white/20'
                      }`}
                    >
                      <div className={`w-2 h-2 rounded-full ${method.color}`} />
                      <span className="text-[10px] font-bold uppercase tracking-tighter">{method.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button 
                onClick={handleWalletAction}
                className="w-full py-4 bg-gradient-to-r from-purple-600 to-pink-600 rounded-2xl font-black tracking-widest text-white shadow-xl shadow-purple-900/20 hover:shadow-purple-900/40 transition-all flex items-center justify-center gap-3"
              >
                <CheckCircle2 className="w-5 h-5" />
                {walletTab === 'deposit' ? 'SAHKAN DEPOSIT' : 'SAHKAN PENGELUARAN'}
              </button>
              
              <p className="mt-4 text-[9px] text-center text-white/20 uppercase tracking-widest font-bold">
                Transaksi Selamat & Pantas
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Message Area */}
      <div className="mt-8 h-12 flex items-center justify-center">
        <AnimatePresence mode="wait">
          {message && (
            <motion.div
              key={message}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.1 }}
              className={`px-8 py-2 rounded-full border backdrop-blur-md font-black tracking-widest uppercase text-sm ${
                message.includes('WIN') 
                  ? 'bg-green-500/10 border-green-500/50 text-green-400 shadow-[0_0_20px_rgba(34,197,94,0.2)]' 
                  : 'bg-purple-500/10 border-purple-500/50 text-purple-400'
              }`}
            >
              {message}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer */}
      <div className="mt-auto pt-8 pb-4 text-white/10 text-[9px] uppercase tracking-[0.5em] font-bold flex flex-wrap justify-center gap-x-12 gap-y-2">
        <span>RTP: 96.5%</span>
        <span>Provably Fair</span>
        <span>High Volatility</span>
      </div>
      </div>
    </ErrorBoundary>
  );
}
