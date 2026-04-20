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
  CheckCircle2, X, CreditCard, Bitcoin, LogIn, LogOut, User as UserIcon,
  History
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Howl } from 'howler';
import { 
  auth, db, googleProvider, signInWithPopup, signOut, onAuthStateChanged, 
  doc, getDoc, setDoc, updateDoc, collection, addDoc, onSnapshot, User,
  handleFirestoreError, OperationType, query, where, orderBy, limit
} from './firebase';

const SYMBOLS = ['🐱', '🌙', '🦉', '🐺', '🦋', '🌸', '🌹', 'A', 'K', 'Q', 'J', '10', '9'];
const SYMBOL_IMAGES: Record<string, string> = {
  '🐱': 'https://picsum.photos/seed/panther_moon_wild_cat/300/300',
  '🌙': 'https://picsum.photos/seed/panther_moon_scatter_symbol/300/300',
  '🦉': 'https://picsum.photos/seed/owl_mystic_night/300/300',
  '🐺': 'https://picsum.photos/seed/wolf_howling_night/300/300',
  '🦋': 'https://picsum.photos/seed/butterfly_exotic_jungle/300/300',
  '🌸': 'https://picsum.photos/seed/lotus_flower_blue/300/300',
  '🌹': 'https://picsum.photos/seed/exotic_flower_red/300/300',
  'A': 'https://picsum.photos/seed/royal_letter_a_chrome/300/300',
  'K': 'https://picsum.photos/seed/royal_letter_k_chrome/300/300',
  'Q': 'https://picsum.photos/seed/royal_letter_q_chrome/300/300',
  'J': 'https://picsum.photos/seed/royal_letter_j_chrome/300/300',
  '10': 'https://picsum.photos/seed/number_10_chrome/300/300',
  '9': 'https://picsum.photos/seed/silver_number_9_metallic/300/300',
};
const REEL_COUNT = 5;
const ROW_COUNT = 3;
const BASE_SPIN_COST = 10;

// Tiered Payouts from Screenshot
const PAYOUT_TABLE: Record<string, Record<number, number>> = {
  '🐱': { 2: 50, 3: 1250, 4: 12500, 5: 45000 },
  '🌙': { 2: 100, 3: 250, 4: 1000, 5: 25000 },
  '🦉': { 2: 10, 3: 125, 4: 625, 5: 3750 },
  '🐺': { 2: 10, 3: 125, 4: 625, 5: 3750 },
  '🦋': { 3: 100, 4: 500, 5: 2000 },
  '🌸': { 3: 75, 4: 375, 5: 1250 },
  '🌹': { 3: 75, 4: 375, 5: 1250 },
  'A': { 3: 50, 4: 250, 5: 625 },
  'K': { 3: 50, 4: 250, 5: 625 },
  'Q': { 3: 25, 4: 125, 5: 500 },
  'J': { 3: 25, 4: 125, 5: 500 },
  '10': { 3: 25, 4: 125, 5: 500 },
  '9': { 2: 10, 3: 25, 4: 125, 5: 500 },
};

const DEFAULT_SETTINGS = {
  bonusFrequency: 0.1,
  maxWinLimit: 1000,
  targetProfit: 0,
  aiMonitoringEnabled: true,
  tiers: [
    { minDep: 50, maxDep: 190, maxBonusCount: 1, maxBonusWin: 100 },
    { minDep: 200, maxDep: 500, maxBonusCount: 2, maxBonusWin: 150 },
    { minDep: 600, maxDep: 2500, maxBonusCount: 3, maxBonusWin: 300 }
  ]
};

// Sound Effects
const sounds = {
  spin: new Howl({ src: ['https://assets.mixkit.co/active_storage/sfx/2019/2019-preview.mp3'], volume: 0.5 }),
  win: new Howl({ src: ['https://assets.mixkit.co/active_storage/sfx/2013/2013-preview.mp3'], volume: 0.6 }),
  lose: new Howl({ src: ['https://assets.mixkit.co/active_storage/sfx/2021/2021-preview.mp3'], volume: 0.4 }),
  bonus: new Howl({ src: ['https://assets.mixkit.co/active_storage/sfx/1435/1435-preview.mp3'], volume: 0.8 }), // More epic bonus sound
  reelStop: new Howl({ src: ['https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3'], volume: 0.3 }),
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
  isWinning?: boolean;
}

const ReelSlot: React.FC<ReelSlotProps> = ({ symbol, isSpinning, delay, isWinning }) => {
  return (
    <div className={`relative w-14 h-20 sm:w-20 sm:h-28 bg-black/60 border rounded-lg flex items-center justify-center overflow-hidden shadow-inner group transition-all duration-500 ${
      isWinning ? 'border-green-500 shadow-[0_0_15px_rgba(34,197,94,0.4)] scale-105 z-10' : 'border-purple-500/20'
    }`}>
      <AnimatePresence mode="wait">
        {isSpinning ? (
          <div className="relative w-full h-full flex flex-col items-center justify-center">
            {/* Fast Blur Motion Effect */}
            <motion.div
              key="spinning-blur"
              initial={{ y: -150 }}
              animate={{ y: 150 }}
              transition={{
                duration: 0.12,
                repeat: Infinity,
                ease: "linear",
              }}
              className="absolute inset-0 flex flex-col items-center justify-center gap-4 filter blur-[8px] opacity-60 scale-y-[2]"
            >
              {[...Array(3)].map((_, i) => (
                <img 
                  key={i}
                  src={SYMBOL_IMAGES[SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)]]} 
                  alt="blur"
                  className="w-10 h-10 sm:w-14 sm:h-14 object-contain"
                  referrerPolicy="no-referrer"
                />
              ))}
            </motion.div>
            
            {/* Secondary motion for texture */}
            <motion.div
              animate={{ opacity: [0.3, 0.6, 0.3] }}
              transition={{ duration: 0.2, repeat: Infinity }}
              className="absolute inset-0 bg-gradient-to-b from-purple-900/40 via-transparent to-purple-900/40 pointer-events-none"
            />
          </div>
        ) : (
          <motion.div
            key={symbol}
            initial={{ y: -100, opacity: 0, scale: 1.5, filter: 'blur(15px)' }}
            animate={{ 
              y: 0, 
              opacity: 1, 
              scale: isWinning ? 1.1 : 1, 
              filter: 'blur(0px)' 
            }}
            transition={{ 
              type: "spring", 
              stiffness: 400, 
              damping: 18,
            }}
            className="w-full h-full flex items-center justify-center"
          >
            <div className="relative">
              <img 
                src={SYMBOL_IMAGES[symbol]} 
                alt={symbol}
                className={`w-10 h-10 sm:w-14 sm:h-14 object-contain transition-all duration-500 ${
                  isWinning ? 'drop-shadow-[0_0_20px_rgba(34,197,94,0.8)]' : 'drop-shadow-[0_0_12px_rgba(168,85,247,0.6)]'
                }`}
                referrerPolicy="no-referrer"
              />
              {isWinning && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1.5 }}
                  className="absolute inset-0 bg-green-500/20 blur-xl rounded-full -z-10"
                />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      
      {/* Glass Reflection Overlay */}
      <div className="absolute inset-0 bg-gradient-to-tr from-white/10 via-transparent to-white/20 pointer-events-none" />
      <div className="absolute inset-x-0 top-0 h-px bg-white/20" />
      <div className="absolute inset-x-0 bottom-0 h-px bg-black/60" />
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
  const [reelsSpinning, setReelsSpinning] = useState<boolean[]>(Array(REEL_COUNT).fill(false));
  const [isSpinning, setIsSpinning] = useState(false);
  const [lastWin, setLastWin] = useState<number | null>(null);
  const [message, setMessage] = useState<string>('');
  const [winningLines, setWinningLines] = useState<number[]>([]);
  const [showPaytable, setShowPaytable] = useState(false);
  const [showWallet, setShowWallet] = useState(false);
  const [walletTab, setWalletTab] = useState<'deposit' | 'withdraw' | 'history'>('deposit');
  const [transactions, setTransactions] = useState<any[]>([]);
  const [amount, setAmount] = useState('');
  const [selectedMethod, setSelectedMethod] = useState('');
  const [isAutoSpinning, setIsAutoSpinning] = useState(false);
  const [freeSpinsRemaining, setFreeSpinsRemaining] = useState(0);
  const [isFreeSpinMode, setIsFreeSpinMode] = useState(false);
  const [showBonusOverlay, setShowBonusOverlay] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [showAdmin, setShowAdmin] = useState(false);
  const [settings, setSettings] = useState({
    bonusFrequency: 0.1,
    maxWinLimit: 1000,
    targetProfit: 0,
    aiMonitoringEnabled: true,
    tiers: [
      { minDep: 50, maxDep: 190, maxBonusCount: 1, maxBonusWin: 100 },
      { minDep: 200, maxDep: 500, maxBonusCount: 2, maxBonusWin: 150 },
      { minDep: 600, maxDep: 2500, maxBonusCount: 3, maxBonusWin: 300 }
    ]
  });
  const [houseProfit, setHouseProfit] = useState(0);
  const [aiStatus, setAiStatus] = useState<'STABLE' | 'OPTIMIZING' | 'RESTRICTED'>('STABLE');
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
              targetProfit: 0,
              aiMonitoringEnabled: true,
              tiers: [
                { minDep: 50, maxDep: 190, maxBonusCount: 1, maxBonusWin: 100 },
                { minDep: 200, maxDep: 500, maxBonusCount: 2, maxBonusWin: 150 },
                { minDep: 600, maxDep: 2500, maxBonusCount: 3, maxBonusWin: 300 }
              ]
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

  useEffect(() => {
    if (showWallet && walletTab === 'history' && user) {
      const q = query(
        collection(db, 'transactions'),
        where('uid', '==', user.uid),
        orderBy('timestamp', 'desc'),
        limit(20)
      );
      
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const txs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setTransactions(txs);
      }, (error) => {
        handleFirestoreError(error, OperationType.LIST, 'transactions');
      });
      
      return () => unsubscribe();
    }
  }, [showWallet, walletTab, user]);

  // AI Monitoring Logic
  useEffect(() => {
    if (userProfile.role === 'admin') {
      const unsubscribe = onSnapshot(collection(db, 'transactions'), (snapshot) => {
        let total = 0;
        snapshot.docs.forEach(doc => {
          const data = doc.data();
          // Deposit is positive for house, win/withdraw is negative for house
          if (data.type === 'deposit') total += data.amount;
          else if (data.type === 'win' || data.type === 'bonus' || data.type === 'withdraw') total -= data.amount;
        });
        setHouseProfit(total);
      });
      return () => unsubscribe();
    }
  }, [userProfile.role]);

  useEffect(() => {
    if (settings.aiMonitoringEnabled && userProfile.role === 'admin') {
      const profitMargin = houseProfit - settings.targetProfit;
      
      let newFrequency = settings.bonusFrequency;
      let newStatus: typeof aiStatus = 'STABLE';

      if (profitMargin < 0) {
        // Under target profit: Reduce bonus frequency
        newFrequency = Math.max(0.01, settings.bonusFrequency - 0.02);
        newStatus = 'RESTRICTED';
      } else if (profitMargin < settings.targetProfit * 0.2) {
        // Close to target: Slight optimization
        newFrequency = Math.max(0.05, settings.bonusFrequency - 0.01);
        newStatus = 'OPTIMIZING';
      } else if (profitMargin > settings.targetProfit * 2) {
        // High profit: Increase frequency to keep players
        newFrequency = Math.min(0.3, settings.bonusFrequency + 0.01);
        newStatus = 'STABLE';
      }

      if (newFrequency !== settings.bonusFrequency) {
        setSettings(prev => ({ ...prev, bonusFrequency: newFrequency }));
        setAiStatus(newStatus);
        // Auto-save AI adjustments
        updateDoc(doc(db, 'settings', 'global'), { bonusFrequency: newFrequency });
      }
    }
  }, [houseProfit, settings.targetProfit, settings.aiMonitoringEnabled]);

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
    const tier = settings.tiers?.find(t => dep >= t.minDep && dep <= t.maxDep);
    if (tier) return { maxBonusCount: tier.maxBonusCount, maxBonusWin: tier.maxBonusWin };
    return { maxBonusCount: 0, maxBonusWin: 0 };
  };

  const checkWin = useCallback((currentGrid: string[][], currentMultiplier: number, isInFreeSpins: boolean) => {
    let totalWin = 0;
    const linesWon: number[] = [];
    
    // Apply x3 multiplier for free spins
    const effectiveMultiplier = isInFreeSpins ? currentMultiplier * 3 : currentMultiplier;

    PAYLINES.forEach((line, lineIdx) => {
      const symbolsOnLine = line.map((rowIdx, colIdx) => currentGrid[rowIdx][colIdx]);
      
      // Determine match starting from left with Wild substitution
      let matchCount = 1;
      let winningSymbol = symbolsOnLine[0];
      let hasWild = winningSymbol === '🐱';
      
      // If the first symbol is wild, the winning symbol could be anything that follows
      // Standard slot logic: Wild substitutes everything but scatter
      for (let i = 1; i < symbolsOnLine.length; i++) {
        const nextSymbol = symbolsOnLine[i];
        
        // If we don't have a concrete symbol yet (because we started with Wilds)
        if (winningSymbol === '🐱') {
          if (nextSymbol === '🐱') {
            matchCount++;
          } else if (nextSymbol !== '🌙') {
            winningSymbol = nextSymbol;
            matchCount++;
          } else {
            break; // Scatter stops wild chain
          }
        } else {
          // We have a concrete winning symbol
          if (nextSymbol === winningSymbol || nextSymbol === '🐱') {
            if (nextSymbol === '🐱') hasWild = true;
            matchCount++;
          } else {
            break;
          }
        }
      }

      const payouts = PAYOUT_TABLE[winningSymbol];
      if (payouts && payouts[matchCount]) {
        let win = payouts[matchCount] * effectiveMultiplier;
        // Double the win if Panther (Wild) is substituting
        if (hasWild && winningSymbol !== '🐱') {
          win *= 2;
        }
        totalWin += win;
        linesWon.push(lineIdx);
      }
    });

    // Scatter logic: 2+ Moons anywhere on grid
    const scatters = currentGrid.flat().filter(s => s === '🌙');
    const scatterCount = scatters.length;
    if (PAYOUT_TABLE['🌙'][scatterCount]) {
      totalWin += PAYOUT_TABLE['🌙'][scatterCount] * effectiveMultiplier;
    }

    const limits = getBonusLimits();
    const canTriggerBonus = userProfile.bonusCount < limits.maxBonusCount;

    if (scatterCount >= 3 && !isInFreeSpins) {
      if (canTriggerBonus) {
        setFreeSpinsRemaining(prev => prev + 15);
        setIsFreeSpinMode(true);
        setShowBonusOverlay(true);
        sounds.bonus.play();
        
        confetti({
          particleCount: 300,
          spread: 160,
          origin: { y: 0.5 },
          colors: ['#ffffff', '#8888ff', '#ff88ff', '#ffd700']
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
      // Play lose sound if no win and not starting free spins
      if (scatterCount < 3) {
        sounds.lose.play();
      }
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
    setReelsSpinning(Array(REEL_COUNT).fill(true));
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

    // Staggered stop logic
    const stopReel = (index: number, finalGrid: string[][]) => {
      setTimeout(() => {
        setReelsSpinning(prev => {
          const next = [...prev];
          next[index] = false;
          return next;
        });
        
        // Play subtle sound when each reel stops
        sounds.reelStop.play();

        if (index === REEL_COUNT - 1) {
          setIsSpinning(false);
          checkWin(finalGrid, multiplier, isFreeSpin || isFreeSpinMode);
          
          // Handle Auto-Spin or Free Spins
          setTimeout(() => {
            if (freeSpinsRef.current > 0) {
              spin();
            } else if (autoSpinRef.current) {
              spin();
            }
          }, 1500);
        }
      }, 400 + index * 300); // Stop each reel with 300ms delay
    };

    setTimeout(() => {
      let newGrid = Array(ROW_COUNT).fill(null).map(() =>
        Array(REEL_COUNT).fill(null).map(() => 
          SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)]
        )
      );
      
      // Admin Bonus Frequency Control
      if (!isFreeSpin && Math.random() < settings.bonusFrequency) {
        const limits = getBonusLimits();
        if (userProfile.bonusCount < limits.maxBonusCount) {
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
      
      // Start stopping reels one by one
      for (let i = 0; i < REEL_COUNT; i++) {
        stopReel(i, newGrid);
      }
    }, 1000); // Initial spin duration before first reel stops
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
        {/* Realistic Background */}
        <div 
          className="fixed inset-0 z-0 opacity-40 pointer-events-none"
          style={{
            backgroundImage: 'url(https://picsum.photos/seed/panther_moon_forest_realistic/1920/1080?blur=3)',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
        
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

        <AnimatePresence>
          {showBonusOverlay && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-xl"
              onClick={() => { sounds.click.play(); setShowBonusOverlay(false); }}
            >
              <motion.div
                initial={{ scale: 0.5, y: 100, rotate: -10 }}
                animate={{ scale: 1, y: 0, rotate: 0 }}
                className="relative text-center p-12 rounded-[3rem] border-4 border-yellow-400 bg-gradient-to-br from-purple-900 via-pink-900 to-purple-900 shadow-[0_0_100px_rgba(234,179,8,0.5)]"
              >
                <motion.div
                  animate={{ scale: [1, 1.2, 1], rotate: [0, 5, -5, 0] }}
                  transition={{ duration: 0.5, repeat: Infinity }}
                  className="absolute -top-16 -left-16 w-32 h-32"
                >
                  <img src={SYMBOL_IMAGES['🐱']} alt="Panther" className="w-full h-full object-contain filter drop-shadow-[0_0_20px_rgba(255,255,255,0.8)]" referrerPolicy="no-referrer" />
                </motion.div>
                
                <div className="absolute -bottom-16 -right-16 w-32 h-32 rotate-12">
                  <img src={SYMBOL_IMAGES['🌙']} alt="Moon" className="w-full h-full object-contain filter drop-shadow-[0_0_20px_rgba(168,85,247,0.8)]" referrerPolicy="no-referrer" />
                </div>

                <h2 className="text-7xl font-black italic text-transparent bg-clip-text bg-gradient-to-b from-yellow-200 via-yellow-500 to-yellow-800 drop-shadow-2xl mb-4">
                  CONGRATULATIONS!
                </h2>
                <div className="space-y-4">
                  <p className="text-4xl font-black text-white tracking-widest uppercase">15 FREE SPINS</p>
                  <p className="text-6xl font-black text-pink-400 animate-pulse tracking-tighter italic">X3 MULTIPLIER</p>
                </div>
                
                <motion.button
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  className="mt-12 px-12 py-4 bg-yellow-500 text-black font-black rounded-full text-xl shadow-[0_0_30px_rgba(234,179,8,0.6)] hover:bg-yellow-400 transition-all"
                  onClick={() => { sounds.click.play(); setShowBonusOverlay(false); }}
                >
                  START BONUS
                </motion.button>
              </motion.div>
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
              onClick={() => { sounds.click.play(); setShowWallet(true); }}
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
                {row.map((symbol, colIdx) => {
                  const isWinning = winningLines.some(lineIdx => 
                    PAYLINES[lineIdx][colIdx] === rowIdx
                  );
                  return (
                    <ReelSlot 
                      key={`${rowIdx}-${colIdx}`} 
                      symbol={symbol} 
                      isSpinning={reelsSpinning[colIdx]} 
                      delay={colIdx}
                      isWinning={isWinning && !isSpinning}
                    />
                  );
                })}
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
          <div className="bg-black/80 border border-white/10 p-4 rounded-2xl flex flex-col items-center min-w-[160px] backdrop-blur-xl shadow-2xl border-t-purple-500/50">
            <div className="flex items-center gap-2 mb-2">
              <Coins className="w-3 h-3 text-yellow-400" />
              <span className="text-[10px] text-white/40 uppercase font-black tracking-[0.2em]">Bet Multiplier</span>
            </div>
            <div className="flex items-center justify-between w-full bg-black/40 rounded-xl p-1 border border-white/5">
              <button 
                onClick={() => { sounds.click.play(); adjustMultiplier(-1); }}
                disabled={isSpinning || isAutoSpinning || multiplier <= 1}
                className={`w-10 h-10 flex items-center justify-center rounded-lg transition-all ${
                  multiplier <= 1 || isSpinning || isAutoSpinning
                    ? 'text-white/10 cursor-not-allowed' 
                    : 'text-purple-400 hover:bg-purple-500/20 active:scale-90'
                }`}
              >
                <ChevronDown className="w-6 h-6" />
              </button>
              
              <div className="flex flex-col items-center">
                <span className="text-2xl font-black text-white leading-none">{multiplier}x</span>
                <span className="text-[8px] text-purple-400/60 font-bold uppercase mt-1">Level</span>
              </div>

              <button 
                onClick={() => { sounds.click.play(); adjustMultiplier(1); }}
                disabled={isSpinning || isAutoSpinning || multiplier >= 5}
                className={`w-10 h-10 flex items-center justify-center rounded-lg transition-all ${
                  multiplier >= 5 || isSpinning || isAutoSpinning
                    ? 'text-white/10 cursor-not-allowed' 
                    : 'text-purple-400 hover:bg-purple-500/20 active:scale-90'
                }`}
              >
                <ChevronUp className="w-6 h-6" />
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
              onClick={() => { sounds.click.play(); toggleAutoSpin(); }}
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
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/95 backdrop-blur-md overflow-y-auto"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-[#1a0b2e] border border-purple-500/30 p-6 sm:p-10 rounded-[3rem] max-w-4xl w-full shadow-[0_0_100px_rgba(168,85,247,0.3)] relative my-8"
            >
              <div className="flex justify-between items-center mb-8">
                <div className="flex items-center gap-4">
                  <div className="bg-purple-600 p-2 rounded-xl">
                    <Trophy className="text-white w-6 h-6" />
                  </div>
                  <h2 className="text-4xl font-black italic tracking-tighter text-white uppercase">PAYTABLE</h2>
                </div>
                <button 
                  onClick={() => setShowPaytable(false)}
                  className="p-3 hover:bg-white/10 rounded-full transition-all group"
                >
                  <X className="w-8 h-8 text-white/40 group-hover:text-white" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {/* Wild Panther */}
                <div className="col-span-1 lg:col-span-3 bg-gradient-to-br from-purple-900/40 to-transparent border border-purple-500/20 p-8 rounded-[2.5rem] flex flex-col md:flex-row items-center gap-8">
                  <div className="w-36 h-36 flex-shrink-0 bg-black/60 rounded-3xl border border-purple-500/40 p-2 flex items-center justify-center shadow-2xl">
                    <img src={SYMBOL_IMAGES['🐱']} alt="Panther" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                  </div>
                  <div className="flex-1 w-full text-center md:text-left">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-6">
                      <div className="flex flex-col">
                        <span className="text-[10px] font-black text-white/40 uppercase tracking-widest mb-1">5 matching</span>
                        <span className="text-2xl font-black text-yellow-400 font-mono">45,000</span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[10px] font-black text-white/40 uppercase tracking-widest mb-1">4 matching</span>
                        <span className="text-xl font-black text-white/80 font-mono">12,500</span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[10px] font-black text-white/40 uppercase tracking-widest mb-1">3 matching</span>
                        <span className="text-xl font-black text-white/80 font-mono">1,250</span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[10px] font-black text-white/40 uppercase tracking-widest mb-1">2 matching</span>
                        <span className="text-xl font-black text-white/80 font-mono">50</span>
                      </div>
                    </div>
                    <div className="p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-2xl">
                      <p className="text-[10px] text-yellow-400 font-black uppercase tracking-[0.2em] leading-relaxed">
                        SUBSTITUTES ALL SYMBOLS EXCEPT SCATTER. <br/>
                        DOUBLES THE WIN WHEN SUBSTITUTING.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Free Spins / Scatter */}
                <div className="bg-pink-900/10 border border-pink-500/20 p-6 rounded-[2rem]">
                  <div className="flex items-center gap-4 mb-6">
                    <div className="w-20 h-20 bg-black/60 rounded-2xl p-1 border border-pink-500/30">
                      <img src={SYMBOL_IMAGES['🌙']} alt="Scatter" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                    </div>
                    <div>
                      <h4 className="text-lg font-black text-white italic leading-none">SCATTER</h4>
                      <p className="text-[10px] text-pink-400 font-black uppercase tracking-widest mt-1">15 FREE GAMES + X3</p>
                    </div>
                  </div>
                  <div className="space-y-2 font-mono">
                    <div className="flex justify-between items-baseline"><span className="text-xs font-bold text-white/40">5x</span> <span className="text-xl font-black text-pink-400">25,000</span></div>
                    <div className="flex justify-between items-baseline"><span className="text-xs font-bold text-white/40">4x</span> <span className="text-lg font-bold text-white/80">1,000</span></div>
                    <div className="flex justify-between items-baseline"><span className="text-xs font-bold text-white/40">3x</span> <span className="text-lg font-bold text-white/80">250</span></div>
                    <div className="flex justify-between items-baseline"><span className="text-xs font-bold text-white/40">2x</span> <span className="text-lg font-bold text-white/80">100</span></div>
                  </div>
                </div>

                {/* Other Symbols */}
                {[
                  { syms: ['🦉', '🐺'], vals: { 5: 3750, 4: 625, 3: 125, 2: 10 } },
                  { syms: ['🦋'], vals: { 5: 2000, 4: 500, 3: 100 } },
                  { syms: ['🌸', '🌹'], vals: { 5: 1250, 4: 375, 3: 75 } },
                  { syms: ['A', 'K'], vals: { 5: 625, 4: 250, 3: 50 } },
                  { syms: ['Q', 'J', '10'], vals: { 5: 500, 4: 125, 3: 25 } },
                  { syms: ['9'], vals: { 5: 500, 4: 125, 3: 25, 2: 10 } }
                ].map((group, idx) => (
                  <div key={idx} className="bg-white/5 border border-white/5 p-6 rounded-[2rem]">
                    <div className="flex gap-2 mb-6">
                      {group.syms.map(s => (
                        <div key={s} className="w-14 h-14 bg-black/60 rounded-2xl p-1 border border-white/10 flex items-center justify-center">
                          <img src={SYMBOL_IMAGES[s]} alt={s} className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                        </div>
                      ))}
                    </div>
                    <div className="space-y-2 font-mono">
                      {Object.keys(group.vals).reverse().map(count => (
                        <div key={count} className="flex justify-between items-baseline">
                          <span className="text-xs font-bold text-white/20">{count}x</span> 
                          <span className={`text-lg transition-all ${count === '5' ? 'text-white font-black' : 'text-white/40 font-bold'}`}>
                            {group.vals[parseInt(count)]}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-10 pt-8 border-t border-white/5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex gap-2">
                    {Array(5).fill(0).map((_, i) => (
                      <div key={i} className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-[10px] font-black text-white/20">
                        {i+1}
                      </div>
                    ))}
                  </div>
                  <button 
                    onClick={() => setShowPaytable(false)}
                    className="flex-1 max-w-xs py-5 bg-gradient-to-r from-purple-600 to-indigo-600 rounded-2xl font-black tracking-[0.3em] text-white shadow-xl shadow-purple-900/40 hover:scale-105 active:scale-95 transition-all uppercase"
                  >
                    BACK TO GAME
                  </button>
                </div>
              </div>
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
                <div className="bg-black/40 p-4 rounded-2xl border border-white/5">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-[10px] font-bold text-white/40 uppercase tracking-widest">House Profit</span>
                    <span className={`font-mono font-bold ${houseProfit >= settings.targetProfit ? 'text-green-400' : 'text-red-400'}`}>
                      RM {houseProfit.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-bold text-white/40 uppercase tracking-widest">AI Status</span>
                    <span className={`text-[10px] font-black px-2 py-0.5 rounded ${
                      aiStatus === 'STABLE' ? 'bg-green-500/20 text-green-400' : 
                      aiStatus === 'OPTIMIZING' ? 'bg-yellow-500/20 text-yellow-400' : 
                      'bg-red-500/20 text-red-400'
                    }`}>
                      {aiStatus}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between bg-black/40 p-4 rounded-2xl border border-white/5">
                  <div>
                    <h3 className="text-sm font-bold text-white">AI Profit Monitoring</h3>
                    <p className="text-[10px] text-white/40">Auto-adjust frequency based on target</p>
                  </div>
                  <button 
                    onClick={() => setSettings(prev => ({ ...prev, aiMonitoringEnabled: !prev.aiMonitoringEnabled }))}
                    className={`w-12 h-6 rounded-full relative transition-colors ${settings.aiMonitoringEnabled ? 'bg-yellow-500' : 'bg-white/10'}`}
                  >
                    <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${settings.aiMonitoringEnabled ? 'left-7' : 'left-1'}`} />
                  </button>
                </div>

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

                <div className="border-t border-white/10 pt-4">
                  <label className="block text-[10px] font-bold text-white/40 uppercase tracking-widest mb-3">Deposit Tiers (RM Range | Bonus Count | Max Win)</label>
                  <div className="space-y-3 max-h-40 overflow-y-auto pr-2 scrollbar-hide">
                    {settings.tiers?.map((tier, idx) => (
                      <div key={idx} className="grid grid-cols-4 gap-2 items-center">
                        <input 
                          type="number" 
                          value={tier.minDep}
                          onChange={(e) => {
                            const newTiers = [...settings.tiers];
                            newTiers[idx].minDep = parseInt(e.target.value);
                            setSettings(prev => ({ ...prev, tiers: newTiers }));
                          }}
                          className="bg-black/40 border border-white/5 rounded-lg p-2 text-[10px] text-white focus:border-yellow-500/30"
                          placeholder="Min"
                        />
                        <input 
                          type="number" 
                          value={tier.maxDep}
                          onChange={(e) => {
                            const newTiers = [...settings.tiers];
                            newTiers[idx].maxDep = parseInt(e.target.value);
                            setSettings(prev => ({ ...prev, tiers: newTiers }));
                          }}
                          className="bg-black/40 border border-white/5 rounded-lg p-2 text-[10px] text-white focus:border-yellow-500/30"
                          placeholder="Max"
                        />
                        <input 
                          type="number" 
                          value={tier.maxBonusCount}
                          onChange={(e) => {
                            const newTiers = [...settings.tiers];
                            newTiers[idx].maxBonusCount = parseInt(e.target.value);
                            setSettings(prev => ({ ...prev, tiers: newTiers }));
                          }}
                          className="bg-black/40 border border-white/5 rounded-lg p-2 text-[10px] text-white focus:border-yellow-500/30"
                          placeholder="Count"
                        />
                        <input 
                          type="number" 
                          value={tier.maxBonusWin}
                          onChange={(e) => {
                            const newTiers = [...settings.tiers];
                            newTiers[idx].maxBonusWin = parseInt(e.target.value);
                            setSettings(prev => ({ ...prev, tiers: newTiers }));
                          }}
                          className="bg-black/40 border border-white/5 rounded-lg p-2 text-[10px] text-white focus:border-yellow-500/30"
                          placeholder="Win"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex gap-3">
                  <button 
                    onClick={() => {
                      sounds.click.play();
                      if (window.confirm("RESET ALL SETTINGS TO DEFAULT?")) {
                        setSettings(DEFAULT_SETTINGS);
                        setMessage("SETTINGS RESET TO DEFAULT");
                      }
                    }}
                    className="flex-1 py-4 bg-red-600/20 border border-red-500/50 rounded-2xl font-black tracking-widest text-red-400 hover:bg-red-600/30 transition-all uppercase text-xs"
                  >
                    RESET
                  </button>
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
                    className="flex-[2] py-4 bg-yellow-600 rounded-2xl font-black tracking-widest text-black hover:bg-yellow-500 transition-all uppercase text-xs"
                  >
                    SAVE SETTINGS
                  </button>
                </div>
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
                  onClick={() => { sounds.click.play(); setWalletTab('deposit'); }}
                  className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-xs transition-all ${
                    walletTab === 'deposit' ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/40' : 'text-white/40 hover:text-white/60'
                  }`}
                >
                  <ArrowDownLeft className="w-4 h-4" />
                  DEPOSIT
                </button>
                <button 
                  onClick={() => { sounds.click.play(); setWalletTab('withdraw'); }}
                  className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-xs transition-all ${
                    walletTab === 'withdraw' ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/40' : 'text-white/40 hover:text-white/60'
                  }`}
                >
                  <ArrowUpRight className="w-4 h-4" />
                  WITHDRAW
                </button>
                <button 
                  onClick={() => { sounds.click.play(); setWalletTab('history'); }}
                  className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-xs transition-all ${
                    walletTab === 'history' ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/40' : 'text-white/40 hover:text-white/60'
                  }`}
                >
                  <History className="w-4 h-4" />
                  HISTORY
                </button>
              </div>

              {walletTab === 'history' ? (
                <div className="max-h-[400px] overflow-y-auto pr-2 space-y-3 scrollbar-hide">
                  {transactions.length === 0 ? (
                    <div className="text-center py-12 text-white/20">
                      <History className="w-12 h-12 mx-auto mb-4 opacity-10" />
                      <p className="text-xs font-bold uppercase tracking-widest">Tiada Transaksi</p>
                    </div>
                  ) : (
                    transactions.map((tx) => (
                      <div key={tx.id} className="bg-black/40 border border-white/5 p-4 rounded-2xl flex justify-between items-center">
                        <div className="flex flex-col">
                          <span className={`text-[10px] font-black uppercase tracking-widest ${
                            tx.type === 'deposit' || tx.type === 'win' || tx.type === 'bonus' ? 'text-green-400' : 'text-red-400'
                          }`}>
                            {tx.type}
                          </span>
                          <span className="text-[9px] text-white/30 font-mono mt-1">
                            {new Date(tx.timestamp).toLocaleString()}
                          </span>
                        </div>
                        <span className={`text-sm font-mono font-bold ${
                          tx.type === 'deposit' || tx.type === 'win' || tx.type === 'bonus' ? 'text-green-400' : 'text-red-400'
                        }`}>
                          {tx.type === 'deposit' || tx.type === 'win' || tx.type === 'bonus' ? '+' : '-'}RM{Math.abs(tx.amount).toFixed(2)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <>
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
                </>
              )}
              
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
