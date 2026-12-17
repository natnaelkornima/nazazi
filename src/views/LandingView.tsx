'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { NavigationTab, PaymentSubmission } from '../types';
import { SubscribeModal } from '../components/SubscribeModal';
import { SubscriptionStatusModal } from '../components/SubscriptionStatusModal';
import { useRegistrationDeadline } from '../hooks/useRegistrationDeadline';
import { useLanguage } from '../context/LanguageContext';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  Smartphone,
  Lock,
  ShieldCheck,
  UserCheck,
  CheckCircle2,
  Clock,
  MessageSquare,
  Plus,
  Mic,
  Info,
  Star,
} from 'lucide-react';

interface LandingViewProps {
  onNavigate: (tab: NavigationTab) => void;
  onOpenVerifyModal?: (submission?: PaymentSubmission | null) => void;
  isVerifyModalOpen?: boolean;
  onCloseVerifyModal?: () => void;
}

interface TestimonialItem {
  id: string;
  name: string;
  role: string;
  city: string;
  plan: string;
  quote: string;
  favoriteVerse: string;
  avatarBg: string;
  avatarInitials: string;
}

export const LandingView: React.FC<LandingViewProps> = ({
  onNavigate,
  onOpenVerifyModal,
  isVerifyModalOpen = false,
  onCloseVerifyModal,
}) => {
  const { language, t } = useLanguage();
  const { isClosed } = useRegistrationDeadline();
  const isAmharic = language === 'am';

  // Modal states
  const [isSubscribeModalOpen, setIsSubscribeModalOpen] = useState(false);
  const [selectedPlanForSubscribe, setSelectedPlanForSubscribe] = useState<string>('');

  // Internal verify status modal state if opened locally without parent prop
  const [localVerifyModalOpen, setLocalVerifyModalOpen] = useState(false);
  const [verifySubmission, setVerifySubmission] = useState<PaymentSubmission | null>(null);

  // FAQ Accordion State
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // URL query params handler for direct campaigns (?plan=6m, ?subscribe=1)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const planParam = params.get('plan') || params.get('plan_name') || params.get('tier');
        const subscribeParam = params.get('subscribe') || params.get('register');

        if (planParam) {
          const lower = planParam.toLowerCase();
          if (lower.includes('1m') || lower.includes('200')) {
            sessionStorage.setItem('nazazi_selected_plan_id', '1m');
            localStorage.setItem('nazazi_selected_plan_id', '1m');
            setSelectedPlanForSubscribe('1 Month Access (200 Birr)');
          } else if (lower.includes('3m') || lower.includes('600')) {
            sessionStorage.setItem('nazazi_selected_plan_id', '3m');
            localStorage.setItem('nazazi_selected_plan_id', '3m');
            setSelectedPlanForSubscribe('3 Months Access (600 Birr)');
          } else if (lower.includes('6m') || lower.includes('1000') || lower.includes('1,000')) {
            sessionStorage.setItem('nazazi_selected_plan_id', '6m');
            localStorage.setItem('nazazi_selected_plan_id', '6m');
            setSelectedPlanForSubscribe('6 Months Access (1,000 Birr)');
          }
        }

        if (subscribeParam === 'true' || subscribeParam === '1') {
          setIsSubscribeModalOpen(true);
        }
      } catch { }
    }
  }, []);

  const handleOpenSubscribe = (planName?: string, price?: string | number) => {
    if (planName && price) {
      const planStr = `${planName} (${price} Birr)`;
      setSelectedPlanForSubscribe(planStr);
      const lower = String(price).toLowerCase();
      if (typeof window !== 'undefined') {
        const planId = lower.includes('600') ? '3m' : lower.includes('1000') || lower.includes('1,000') ? '6m' : '1m';
        try {
          sessionStorage.setItem('nazazi_selected_plan_id', planId);
          localStorage.setItem('nazazi_selected_plan_id', planId);
        } catch { }
      }
    } else {
      setSelectedPlanForSubscribe('');
    }
    setIsSubscribeModalOpen(true);
  };

  const scrollToPricing = () => {
    const el = document.getElementById('pricing');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      handleOpenSubscribe();
    }
  };

  const handleTriggerVerifyModal = (sub?: PaymentSubmission | null) => {
    if (onOpenVerifyModal) {
      onOpenVerifyModal(sub || null);
    } else {
      setVerifySubmission(sub || null);
      setLocalVerifyModalOpen(true);
    }
  };

  const handleCloseVerify = () => {
    if (onCloseVerifyModal) {
      onCloseVerifyModal();
    }
    setLocalVerifyModalOpen(false);
    setVerifySubmission(null);
  };

  const pricingPlans = isAmharic
    ? [
      {
        id: '6m',
        name: 'የ6 ወር አገልግሎት',
        shortTitle: '6 ወር',
        price: '1,000',
        originalPrice: '1,200',
        period: 'ለ180 ቀናት',
        badge: 'የግማሽ ዓመት ምርጫ',
        durationSubtitle: '180 ተከታታይ ማለዳዎች',
        savingsBadge: 'የ200 ብር ቅናሽ ያካተተ',
        recommended: true,
        cta: 'ለ6 ወር ይመዝገቡ',
        description:
          'ለግማሽ ዓመት ለራስዎ ወይም ለቤተሰብዎ የዕለት ተስፋና መንፈሳዊ ብርታትን የሚያበረክቱበት የተሟላ እቅድ።',
        monthlyBreakdown: 'በወር ~166 ብር ብቻ',
        features: [
          'ለ180 ተከታታይ ቀናት በየማለዳው የሚላክ መንፈሳዊ ቃል',
          'የ200 ብር ቅናሽ (ከ1,200 ብር ወደ 1,000 ብር ዝቅ ያለ)',
          'ቀጥተኛ የደንበኞች ድጋፍ አገልግሎት',
          'የአገልግሎት ጊዜው ሊጠናቀቅ ሲል አስቀድሞ የሚላክ ማስታወሻ',
          'በማንኛውም ጊዜ የቀሪ ቀናት ሁኔታን በስልክ ማረጋገጥ',
        ],
      },
      {
        id: '3m',
        name: 'የ3 ወር አገልግሎት',
        shortTitle: '3 ወር',
        price: '600',
        originalPrice: null,
        period: 'ለ90 ቀናት',
        badge: 'የሩብ ዓመት ጉዞ',
        durationSubtitle: '90 ተከታታይ ማለዳዎች',
        savingsBadge: null,
        recommended: false,
        cta: 'ለ3 ወር ይመዝገቡ',
        description:
          'ለተከታታይ ሩብ ዓመት ማለዳዎን በእግዚአብሔር ቃል ለመክፈትና መንፈሳዊ ብርታትን ሳይቋረጥ ለማግኘት።',
        monthlyBreakdown: 'በወር 200 ብር',
        features: [
          'ለ90 ተከታታይ ቀናት የማያቋርጥ የጠዋት ቃል',
          'ያለ ኢንተርኔት በማንኛውም ስልክ በ SMS',
          'የስልክ ቁጥር መቀየር ቢያስፈልግ ፈጣን ማስተካከያ',
          'በማንኛውም ጊዜ የቀሪ ቀናት ሁኔታን በስልክ የማረጋገጥ እድል',
          'ቀጥተኛ የደንበኞች ድጋፍ',
        ],
      },
      {
        id: '1m',
        name: 'የ1 ወር አገልግሎት',
        shortTitle: '1 ወር',
        price: '200',
        originalPrice: null,
        period: 'ለ30 ቀናት',
        badge: 'የ30 ቀናት ጅማሮ',
        durationSubtitle: '30 ተከታታይ ማለዳዎች',
        savingsBadge: null,
        recommended: false,
        cta: 'ለ1 ወር ይመዝገቡ',
        description:
          'ቀንዎን በየማለዳው በሚደርሱ የእግዚአብሔር ቃላት በሰላም ለመጀመር የሚያስችል የመነሻ እቅድ።',
        monthlyBreakdown: '200 ብር / በወር',
        features: [
          'በየማለዳው የሚደርስ የእለቱ የመጽሐፍ ቅዱስ ቃል',
          'ያለ ኢንተርኔት በቀጥታ በማንኛውም ስልክ በ SMS',
          'ቀጥተኛ የቴሌብር ወይም የንግድ ባንክ ክፍያ',
          'ምንም መለያ ወይም የይለፍ ቃል (Password) አይጠይቅም',
          'ፈጣን የክፍያ እና የስልክ ቁጥር ማረጋገጫ',
        ],
      },
    ]
    : [
      {
        id: '6m',
        name: '6 Months Access',
        shortTitle: '6 Months',
        price: '1,000',
        originalPrice: '1,200',
        period: 'for 180 days',
        badge: 'Half-Year Choice',
        durationSubtitle: '180 consecutive mornings',
        savingsBadge: 'Save 200 ETB',
        recommended: true,
        cta: 'Start 6 Months',
        description:
          'Our most dedicated plan. Half a year of peaceful morning Scripture for you or a loved one.',
        monthlyBreakdown: 'Only ~166 ETB / month',
        features: [
          '180 consecutive mornings of Scripture via SMS',
          'Built-in 200 ETB savings (1,000 vs 1,200 ETB)',
          'Advance renewal reminder before expiration',
          'Direct priority subscriber assistance',
          'Real-time remaining subscription check anytime',
        ],
      },
      {
        id: '3m',
        name: '3 Months Access',
        shortTitle: '3 Months',
        price: '600',
        originalPrice: null,
        period: 'for 90 days',
        badge: 'Quarterly Walk',
        durationSubtitle: '90 consecutive mornings',
        savingsBadge: null,
        recommended: false,
        cta: 'Start 3 Months',
        description:
          'A steady 90-day spiritual walk to keep your mornings rooted in encouragement and God’s Word.',
        monthlyBreakdown: '200 ETB / month',
        features: [
          '90 consecutive mornings of Scripture via SMS',
          'Uninterrupted morning broadcast delivery',
          'Quick assistance if your phone number changes',
          'Real-time remaining subscription check anytime',
          'Direct subscriber support',
        ],
      },
      {
        id: '1m',
        name: '1 Month Access',
        shortTitle: '1 Month',
        price: '200',
        originalPrice: null,
        period: 'for 30 days',
        badge: '30-Day Starter',
        durationSubtitle: '30 consecutive mornings',
        savingsBadge: null,
        recommended: false,
        cta: 'Start 1 Month',
        description:
          'Start each morning centered in peace and daily Scripture, delivered quietly to your mobile phone.',
        monthlyBreakdown: '200 ETB / month',
        features: [
          'Daily morning Scripture verse via SMS',
          'Direct mobile phone delivery — zero data needed',
          'Instant phone approval status check',
          'No password or registration account required',
          'Simple CBE or Telebirr bank transfer',
        ],
      },
    ];

  const faqs = isAmharic
    ? [
      {
        q: '«ናዛዚ» ማለት ምን ማለት ነው? ዓላማውስ ምንድን ነው?',
        a: '«ናዛዚ» ማለት በግዕዝ «አጽናኝ» ወይም «ተስፋ ሰጪ» ማለት ነው። ዓላማችን በዕለት ተዕለት የሕይወት ውጣ ውረድ ውስጥ ለደከሙና መንፈሳዊ ብርታትን ለሚሹ ወገኖች፣ በየማለዳው የሚያጽናኑና የሚያንፁ የመጽሐፍ ቅዱስ ጥቅሶችን በቀጥታ በSMS ማድረስ ነው።',
      },
      {
        q: 'ለመመዝገብ አካውንት መክፈት ወይም ኢሜይል ያስፈልጋል?',
        a: 'አያስፈልግም። ምንም ዓይነት ኢሜይል፣ ፓስወርድ ወይም አካውንት መክፈት ሳይጠበቅብዎት መልእክቱ እንዲደርስዎት የሚፈልጉበትን የስልክ ቁጥር ብቻ በማስገባት መመዝገብ ይችላሉ። ለወላጆችዎ ወይም ለወዳጅዎም የእነሱን ስልክ ቁጥር በማስገባት በቀላሉ መመዝገብ ይችላሉ።',
      },
      {
        q: 'የከፈልኩት ክፍያ መጽደቁን እንዴት ማረጋገጥ እችላለሁ?',
        a: 'በቴሌብር ወይም በንግድ ባንክ (CBE) ክፍያዎን እንደፈጸሙ ሲስተሙ ወዲያውኑ በራሱ ያረጋግጣል። በተጨማሪም ድረ-ገጹ ላይ ያለውን «የአባልነት ሁኔታዎን ያረጋግጡ» የሚለውን በመጫንና ስልክ ቁጥርዎን በማስገባት በማንኛውም ሰዓት ማረጋገጥ ይችላሉ።',
      },
      {
        q: 'የስልክ ቁጥሬ ደህንነት የተጠበቀ እና ምስጢራዊ ነው?',
        a: 'አዎ፣ በሚገባ የተጠበቀ ነው። ስልክ ቁጥርዎ የዕለቱን የመጽሐፍ ቅዱስ ቃል ለመላክ ብቻ ጥቅም ላይ ይውላል። ለማንኛውም ሶስተኛ ወገን ወይም ለማስታወቂያ ድርጅቶች አሳልፈን አንሰጥም።',
      },
      {
        q: 'መልእክቶቹ በምን ሰዓት ነው ወደ ስልኬ የሚደርሱኝ?',
        a: 'መልእክቶቹ በየዕለቱ ማለዳ ልክ ከጠዋቱ 12:30 ሰዓት (በኢትዮጵያ አቆጣጠር) ወደ ስልክዎ ይላካሉ። ኢንተርኔት ስለማይጠይቅ በማንኛውም የሞባይል ስልክ ላይ ይደርስዎታል።',
      },
    ]
    : [
      {
        q: 'What does Nazazi mean and what is its mission?',
        a: 'Nazazi means "Comforter" or "Encourager". Our mission is to deliver uplifting Bible verses and Christian spiritual encouragement directly to your mobile phone every morning.',
      },
      {
        q: 'Do I need to create an account or provide a password?',
        a: 'No. No password, username, or login account is required. Simply provide your name, phone number, and a screenshot of your bank transfer receipt.',
      },
      {
        q: 'How do I check if my payment has been approved?',
        a: 'You can verify anytime by clicking "Verify Status" in the header or footer, then entering your registered Ethiopian phone number to view your real-time approval status.',
      },
      {
        q: 'Is my phone number kept private and safe?',
        a: 'Yes. Subscriber information is handled with strict confidentiality and is used exclusively for Nazazi spiritual SMS broadcasts. We never share your contact details.',
      },
      {
        q: 'What time of day are the SMS messages delivered?',
        a: 'Messages are broadcast every morning directly to your phone, helping you begin each day rooted in peace, hope, and God\'s Word.',
      },
    ];

  const testimonials: TestimonialItem[] = isAmharic
    ? [
      {
        id: 'tesfaye',
        name: 'አባ ተስፋዬ ገ/ማሪያም',
        role: 'ጡረተኛ መምህር',
        city: 'አዲስ አበባ',
        plan: 'የ1 ወር አባል',
        quote: '«በየማለዳው 12:30 በመደበኛዋ የኪስ ስልኬ ላይ የሚገባው የእግዚአብሔር ቃል ቀኔን በሰላምና በምስጋና እንድጀምር ብርታት ሆኖኛል።»',
        favoriteVerse: 'መዝሙር 46:1',
        avatarBg: 'from-[#981C00] to-[#7A1D28]',
        avatarInitials: 'ተገ',
      },
      {
        id: 'yonas',
        name: 'ዮናስ ታደሰ',
        role: 'ከውጭ ሀገር ለእናቱ ያስመዘገበ',
        city: 'ባህር ዳር',
        plan: 'የ6 ወር አባል',
        quote: '«ለእናቴ በቴሌብር የ6 ወር ምዝገባ አድርጌላት ነበር። በየሳምንቱ ስንደዋወል ጥቅሶቹ እንዴት እንደሚያጽናኗት በደስታ ትነግረኛለች።»',
        favoriteVerse: 'ኢሳይያስ 40:31',
        avatarBg: 'from-[#B45309] to-[#92400E]',
        avatarInitials: 'ዮታ',
      },
      {
        id: 'selamawit',
        name: 'ዶ/ር ሰላማዊት አበበ',
        role: 'የሕክምና ባለሙያ',
        city: 'ሐዋሳ',
        plan: 'የ6 ወር አባል',
        quote: '«ከሆስፒታል የሌሊት ፈረቃዬ በኋላ በጠዋት የሚደርሰኝ ቃል ለነፍሴ እረፍት ይሰጣል። አጭር፣ ግልጽ እና ልብ የሚነካ ነው።»',
        favoriteVerse: 'ፊልጵስዩስ 4:6-7',
        avatarBg: 'from-[#0F766E] to-[#115E59]',
        avatarInitials: 'ሰአ',
      },
      {
        id: 'martha',
        name: 'ማርታ ኃይሌ',
        role: 'የዩኒቨርሲቲ ተማሪ',
        city: 'አዲስ አበባ',
        plan: 'የ3 ወር አባል',
        quote: '«በፈተና ወቅት ማለዳዬን በእግዚአብሔር ቃል መጀመሬ ውስጣዊ መረጋጋትን ሰጥቶኛል። ያለ ኢንተርኔት በSMS መምጣቱ ለተማሪዎች በጣም አመቺ ነው።»',
        favoriteVerse: 'ማቴዎስ 11:28',
        avatarBg: 'from-[#7C3AED] to-[#5B21B6]',
        avatarInitials: 'ማኃ',
      },
      {
        id: 'dawit',
        name: 'ቀሲስ ዳዊት ወ/ሚካኤል',
        role: 'የመንፈሳዊ ትምህርት አገልጋይ',
        city: 'አዳማ',
        plan: 'የ6 ወር አባል',
        quote: '«የሚላኩት ጥቅሶች በጥሞና የተመረጡ፣ መንፈስን የሚያድሱ እና የዕለት ውሏችንን በጸሎት እንድንመራ የሚያነሳሱ ናቸው።»',
        favoriteVerse: 'መዝሙር 23:1',
        avatarBg: 'from-[#981C00] to-[#5A1200]',
        avatarInitials: 'ዳወ',
      },
      {
        id: 'birhanu',
        name: 'ብርሃኑ አሰፋ',
        role: 'ነጋዴ',
        city: 'አዲስ አበባ፣ መርካቶ',
        plan: 'የ6 ወር አባል',
        quote: '«ጠዋት ወደ ሥራዬ ስወጣ ቀኔን በፈጣሪ ቃል መክፈት ልማዴ ሆኗል። ሁሌም ልክ 12:30 ላይ ሳይዛነፍ መድረሱ ያስመሰግናል።»',
        favoriteVerse: 'ምሳሌ 3:5-6',
        avatarBg: 'from-[#C2410C] to-[#9A3412]',
        avatarInitials: 'ብአ',
      },
    ]
    : [
      {
        id: 'tesfaye',
        name: 'Aba Tesfaye G/Mariam',
        role: 'Retired Teacher',
        city: 'Addis Ababa',
        plan: '1-Year Member',
        quote: '"The 6:30 AM Scripture on my simple phone helps me start each day anchored in God’s peace."',
        favoriteVerse: 'Psalm 46:1',
        avatarBg: 'from-[#981C00] to-[#7A1D28]',
        avatarInitials: 'TG',
      },
      {
        id: 'yonas',
        name: 'Yonas Tadesse',
        role: 'Diaspora (Gift for Mother)',
        city: 'Bahir Dar',
        plan: '1-Year Member',
        quote: '"I subscribed for my mother via Telebirr. Every week, she happily shares how the verses encourage her."',
        favoriteVerse: 'Isaiah 40:31',
        avatarBg: 'from-[#B45309] to-[#92400E]',
        avatarInitials: 'YT',
      },
      {
        id: 'selamawit',
        name: 'Dr. Selamawit Abebe',
        role: 'Physician',
        city: 'Hawassa',
        plan: '6-Month Member',
        quote: '"Coming off overnight hospital shifts, the morning verse brings true rest to my weary spirit."',
        favoriteVerse: 'Philippians 4:6-7',
        avatarBg: 'from-[#0F766E] to-[#115E59]',
        avatarInitials: 'SA',
      },
      {
        id: 'martha',
        name: 'Martha Haile',
        role: 'University Student',
        city: 'Addis Ababa',
        plan: '3-Month Member',
        quote: '"Starting mornings with Scripture during exams gives me calm focus. Reaching me via SMS without data is perfect."',
        favoriteVerse: 'Matthew 11:28',
        avatarBg: 'from-[#7C3AED] to-[#5B21B6]',
        avatarInitials: 'MH',
      },
      {
        id: 'dawit',
        name: 'Kesis Dawit W/Michael',
        role: 'Ministry Worker',
        city: 'Adama',
        plan: '1-Year Member',
        quote: '"Carefully chosen with spiritual reverence, these verses anchor everyday life in quiet prayer."',
        favoriteVerse: 'Psalm 23:1',
        avatarBg: 'from-[#981C00] to-[#5A1200]',
        avatarInitials: 'DW',
      },
      {
        id: 'birhanu',
        name: 'Birhanu Assefa',
        role: 'Merchant',
        city: 'Merkato',
        plan: '6-Month Member',
        quote: '"Opening my day in the market with God’s Word has become my anchor. Its punctual delivery is admirable."',
        favoriteVerse: 'Proverbs 3:5-6',
        avatarBg: 'from-[#C2410C] to-[#9A3412]',
        avatarInitials: 'BA',
      },
    ];

  return (
    <div className="space-y-24 sm:space-y-36 pb-20 sm:pb-32 overflow-hidden">
      {/* ========================================================
          1. HERO SECTION
          Editorial, calm, high-contrast, uncluttered.
          Includes authentic SMS preview inside realistic phone.
          ======================================================== */}
      <section className="pt-12 sm:pt-16 lg:pt-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
          {/* Hero Left Column: Editorial Headline & Actions */}
          <div className="lg:col-span-7 space-y-6 sm:space-y-7 text-center md:text-left">
            {/* Main Headline */}
            <h1 className="font-bela-bereka text-[7.5rem] sm:text-[10.5rem] md:text-[12rem] lg:text-[13.5rem] xl:text-[15.5rem] font-bold tracking-tight text-[#981C00] dark:text-[#C43214] leading-[0.82] -mt-3 sm:-mt-5 mb-0! text-left">
              ናዛዚ
            </h1>

            {/* Tagline Subheadline */}
            <h2 className="text-xl sm:text-2xl lg:text-[1.75rem] font-bold tracking-tight text-[#24211F] dark:text-[#FAF8F5] leading-snug text-left mt-0!">
              {isAmharic ? (
                <>
                  ለዛለች ነፍስ እረፍት፣ በየዕለቱ{' '}
                  <span className="text-[#981C00] dark:text-[#C43214]">ተስፋ</span>ና ብርታት
                </>
              ) : (
                <>
                  Rest for the weary soul, daily{' '}
                  <span className="text-[#981C00] dark:text-[#C43214]">hope</span> and strength
                </>
              )}
            </h2>

            {/* Supporting Paragraph */}
            <p className="text-base sm:text-lg text-[#706A65] dark:text-[#A8A19A] leading-relaxed max-w-xl mx-auto md:mx-0 font-normal">
              {isAmharic
                ? 'ልብን የሚያጽናኑ እና መንፈስን የሚያድሱ መልክቶች በየማለዳው በቀጥታ ወደ ስልክዎ በSMS ይላካሉ።'
                : 'Heart-comforting and spirit-refreshing messages delivered directly to your phone via SMS every morning.'}
            </p>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center md:justify-start gap-3 pt-2">
              <button
                onClick={isClosed ? () => setIsSubscribeModalOpen(true) : scrollToPricing}
                className="h-11 px-6 rounded-[15px] bg-[#981C00] hover:bg-[#7A1D28] text-white text-sm font-bold tracking-tight transition-all duration-150 cursor-pointer flex items-center justify-center gap-2 shadow-xs"
              >
                {isClosed ? (
                  <span className="inline-flex items-center gap-2">
                    <Lock className="w-4 h-4" />
                    <span>{isAmharic ? 'የምዝገባ ጊዜ ተጠናቋል' : 'Registration Closed'}</span>
                  </span>
                ) : (
                  <>
                    <span>{isAmharic ? 'ይመዝገቡ' : 'Subscribe'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <button
                onClick={() => handleTriggerVerifyModal(null)}
                className="h-11 px-5 rounded-[15px] bg-[#FFFFFF] dark:bg-[#1D1A18] hover:bg-[#F3EFEA] dark:hover:bg-[#25221F] border border-[#E8E4DF] dark:border-[#2C2825] text-sm font-semibold text-[#24211F] dark:text-[#FAF8F5] transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-xs"
              >
                <Smartphone className="w-4 h-4 text-[#706A65] dark:text-[#A8A19A]" />
                <span>{isAmharic ? 'የአባልነት ማረጋገጫ' : 'Check Approval Status'}</span>
              </button>
            </div>


          </div>

          {/* Hero Right Column: Authentic Physical Smartphone & SMS Messages App Preview */}
          <div className="hidden md:flex lg:col-span-5 flex-col items-center">
            {/* Physical Smartphone Chassis with Slim Bezel & Spacious Width */}
            <div className="relative w-full max-w-[365px] sm:max-w-[415px] lg:max-w-[440px]">
              {/* Soft Ambient Ground Shadow */}
              <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 w-[90%] h-10 bg-black/40 blur-2xl rounded-full pointer-events-none" />

              {/* Outer Phone Aluminum/Titanium Frame - Sleek Ultra-Thin Bezel */}
              <div className="relative rounded-[50px] p-[3.5px] sm:p-[4.5px] bg-gradient-to-b from-[#44414C] via-[#24232A] to-[#131217] shadow-[0_36px_85px_-15px_rgba(0,0,0,0.65),0_0_0_1px_rgba(255,255,255,0.22),inset_0_1px_1.5px_rgba(255,255,255,0.45)]">
                {/* Physical Hardware Buttons */}
                {/* Left Silent / Action Switch */}
                <div className="absolute -left-[2.5px] top-24 w-[2.5px] h-7 bg-[#323038] rounded-l-xs shadow-xs border-y border-l border-white/20" />
                {/* Left Volume Up */}
                <div className="absolute -left-[2.5px] top-36 w-[2.5px] h-12 bg-[#323038] rounded-l-xs shadow-xs border-y border-l border-white/20" />
                {/* Left Volume Down */}
                <div className="absolute -left-[2.5px] top-51 w-[2.5px] h-12 bg-[#323038] rounded-l-xs shadow-xs border-y border-l border-white/20" />
                {/* Right Power Button */}
                <div className="absolute -right-[2.5px] top-34 w-[2.5px] h-16 bg-[#323038] rounded-r-xs shadow-xs border-y border-r border-white/20" />

                {/* Top Speaker Ear-piece Micro Slit embedded in bezel */}
                <div className="absolute top-[1.5px] left-1/2 -translate-x-1/2 w-12 h-[2px] bg-[#0F0E13] rounded-full z-30 opacity-80" />

                {/* Inner Screen Display (Spacious Proportions & Ultra-Thin Bezel) */}
                <div className="w-full aspect-[9/18.2] rounded-[46px] overflow-hidden bg-[#FFFFFF] dark:bg-[#000000] border border-black/30 relative flex flex-col justify-between select-none shadow-inner">
                  {/* Glass Sheen / Specular Light Reflection */}
                  <div className="absolute inset-0 pointer-events-none rounded-[46px] bg-gradient-to-tr from-transparent via-white/[0.02] to-white/[0.08] z-30" />

                  {/* Top iOS Status Bar */}
                  <div className="relative pt-3 px-5 pb-2 flex items-center justify-between text-[#000000] dark:text-[#FFFFFF] z-20">
                    {/* Left Ear: Authentic iOS Time */}
                    <div className="w-[68px] flex items-center justify-center z-10">
                      <span className="font-sans font-semibold text-[12px] tracking-[-0.02em] leading-none tabular-nums">
                        {isAmharic ? '12:30' : '9:41'}
                      </span>
                    </div>

                    {/* Dynamic Island — Centered Pill with Subtle Optical Camera Lens */}
                    <div className="absolute left-1/2 -translate-x-1/2 top-2.5 w-[88px] h-[23px] bg-[#000000] rounded-full flex items-center justify-between px-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.25)] dark:ring-1 dark:ring-white/[0.12] z-30 pointer-events-none">
                      <div className="w-2 h-2 rounded-full bg-[#0C0D12]" />
                      <div className="w-2.5 h-2.5 rounded-full bg-[#0B1020] ring-1 ring-[#1D253B]/80 flex items-center justify-center">
                        <div className="w-1 h-1 rounded-full bg-[#2B4380]/75" />
                      </div>
                    </div>

                    {/* Right Ear: Authentic iOS Signal, Wi-Fi & Battery */}
                    <div className="w-[68px] flex items-center justify-center gap-1.5 text-current z-10">
                      {/* Cellular Signal Bars */}
                      <svg className="w-[14px] h-[10px] shrink-0" viewBox="0 0 17 11" fill="currentColor" aria-hidden="true">
                        <rect x="0.5" y="7" width="2.6" height="3.5" rx="0.9" />
                        <rect x="4.6" y="5" width="2.6" height="5.5" rx="0.9" />
                        <rect x="8.7" y="2.8" width="2.6" height="7.7" rx="0.9" />
                        <rect x="12.8" y="0.5" width="2.6" height="10" rx="0.9" />
                      </svg>

                      {/* Wi-Fi Arcs */}
                      <svg className="w-[13px] h-[10px] shrink-0" viewBox="0 0 16 12" fill="currentColor" aria-hidden="true">
                        <path d="M8 9.6a1.35 1.35 0 1 0 0 2.7 1.35 1.35 0 0 0 0-2.7Zm-3.15-2.1a4.7 4.7 0 0 1 6.3 0 .65.65 0 0 0 .92-.92 6 6 0 0 0-8.14 0 .65.65 0 0 0 .92.92Zm-2.4-2.45a8.15 8.15 0 0 1 11.1 0 .65.65 0 0 0 .92-.92 9.45 9.45 0 0 0-12.94 0 .65.65 0 0 0 .92.92ZM.97 2.6a11.6 11.6 0 0 1 14.06 0 .65.65 0 1 0 .8-1.02 12.9 12.9 0 0 0-15.66 0 .65.65 0 1 0 .8 1.02Z" />
                      </svg>

                      {/* iOS Battery */}
                      <svg className="w-[21px] h-[10.5px] shrink-0" viewBox="0 0 25 12" fill="none" aria-hidden="true">
                        <rect x="0.75" y="0.75" width="20.5" height="10.5" rx="3.2" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1.2" />
                        <rect x="2.3" y="2.3" width="15.5" height="7.4" rx="1.6" fill="currentColor" />
                        <path d="M22.8 4.2v3.6a1.5 1.5 0 0 0 0-3.6Z" fill="currentColor" fillOpacity="0.45" />
                      </svg>
                    </div>
                  </div>

                  {/* Messages App Navigation Bar - Centered Nazazi Text Profile */}
                  <div className="relative px-4 py-1.5 bg-[#F9F9FB]/95 dark:bg-[#161618]/95 backdrop-blur-md border-b border-[#D1D1D6] dark:border-[#2C2C2E] flex items-center justify-center z-10">
                    {/* Left Back Arrow */}
                    <div className="absolute left-3.5 flex items-center text-[#007AFF] dark:text-[#0A84FF]">
                      <ChevronLeft className="w-5 h-5 -ml-1 stroke-[2.5]" />
                    </div>

                    {/* Centered Contact Profile */}
                    <div className="flex flex-col items-center justify-center">
                      <div className="w-7 h-7 rounded-full bg-gradient-to-b from-[#7A1D28] to-[#981C00] flex items-center justify-center shadow-xs mb-0.5 ring-1 ring-black/5 dark:ring-white/10 overflow-hidden p-1.5">
                        <img
                          src="/assets/aistudio/White_Flame_Shield_Emblem_4bee9219.png"
                          alt="Nazazi Text"
                          className="w-full h-full object-contain mix-blend-screen select-none"
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-[12px] font-bold text-[#000000] dark:text-[#FFFFFF] leading-none tracking-tight">
                          Nazazi Text
                        </span>
                        <CheckCircle2 className="w-3 h-3 text-[#007AFF] fill-[#007AFF] text-white inline-block shrink-0" />
                      </div>
                    </div>

                    {/* Right Info Action */}
                    <div className="absolute right-3.5 flex items-center text-[#007AFF] dark:text-[#0A84FF]">
                      <Info className="w-4 h-4" />
                    </div>
                  </div>

                  {/* Real SMS Conversation Thread Canvas */}
                  <div className="px-3 sm:px-3.5 py-2.5 flex-1 flex flex-col justify-end gap-1.5 bg-[#FFFFFF] dark:bg-[#000000] overflow-hidden">
                    {[
                      {
                        id: 'msg-1',
                        am: 'የክርስቶስ ፍቅር ብቻ ሊሞላው የሚችለው የልብ ባዶነት አለ ::',
                        en: 'There is an emptiness of heart that only the love of Christ can fill.',
                        time: '6:00 AM',
                        dateAfter: 'Saturday, December 12',
                      },
                      {
                        id: 'msg-2',
                        am: 'ክርስቶስ ከባዱን ውጊያ የሚሰጠው ለጠንካራ ወታደሮቹ ነው :: ክርስቶስን ጦር ጋሻ አድርገን እንዋጋ ::',
                        en: 'Christ gives the hardest battles to His strongest soldiers. Let us fight with Christ as our shield.',
                        time: '6:00 AM',
                        dateAfter: 'Sunday, December 13',
                      },
                      {
                        id: 'msg-3',
                        am: 'ተስፋ ከቆረጥክ በመስቀል ላይ ከጌታ ቀኝ የተሰቀለውን ወንበዴ አስብ ያለቀ ታሪክ እንደ አዲስ ነው የተጀመረው !',
                        en: "If you lose hope, remember the thief on the cross at the Lord's right—a finished story began anew!",
                        time: '6:00 AM',
                        dateAfter: 'Monday, December 14',
                      },
                      {
                        id: 'msg-4',
                        am: 'ጌታዬ ሆይ አንተ እኔ ለራሴ ከማስበው በላይ ታስብልኛለህና ሀሳቤን ሁሉ ባንተ ላይ እንድጥል እርዳኝ !',
                        en: 'My Lord, since You care for me more than I care for myself, help me cast all my cares upon You!',
                        time: '6:00 AM',
                        dateAfter: 'Tuesday, December 15',
                      },
                      {
                        id: 'msg-5',
                        am: 'እግዚአብሔርን ወዳጁ የሚያደርግ ሰው ፈጽሞ ብቻውን አይደለም ::',
                        en: 'The one who makes God their friend is never truly alone.',
                        time: '6:00 AM',
                        dateAfter: 'Wednesday, December 16',
                      },
                      {
                        id: 'msg-6',
                        am: 'ሳልጠይቅህ ስለሰጠኸኝ ጠይቄህም ስላልሰጠኸኝ ተመስገን ስለማይነገር ስጦታህም ተመስገን ::',
                        en: 'Thank You for what You gave me without me asking, and thank You for what You withheld when I asked—thank You for Your indescribable gift.',
                        time: '6:00 AM',
                        dateAfter: 'Thursday, December 17',
                      },
                      {
                        id: 'msg-7',
                        am: 'እግዚአብሔር ታሪካችንን ከመጨረሻው ጀምሮ ያውቀዋል፤ ስለዚህ መሀሉን አይተን አንደንግጥ !',
                        en: 'God knows our story from the end; therefore let us not be alarmed by the middle!',
                        time: '6:00 AM',
                        dateAfter: null,
                      },
                    ].map((msg, idx) => (
                      <React.Fragment key={msg.id}>
                        <motion.div
                          initial={{ opacity: 0, y: 12, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{
                            duration: 0.38,
                            delay: 0.08 + idx * 0.09,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          className="flex items-end gap-1.5"
                        >
                          <div className="max-w-[79%] bg-[#E9E9EB] dark:bg-[#26252A] text-[#000000] dark:text-[#FFFFFF] rounded-[16px] px-3 py-1.5 shadow-2xs border border-black/[0.04] dark:border-white/[0.06]">
                            <p className="text-[10.5px] leading-[1.45] text-[#000000] dark:text-[#FFFFFF] font-medium font-amharic">
                              {isAmharic ? msg.am : msg.en}
                            </p>
                          </div>
                          <span className="text-[8.5px] text-[#8E8E93] font-medium shrink-0 pb-0.5 tabular-nums">
                            {msg.time}
                          </span>
                        </motion.div>

                        {msg.dateAfter && (
                          <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{
                              duration: 0.3,
                              delay: 0.12 + idx * 0.09,
                            }}
                            className="text-center py-0.5"
                          >
                            <span className="text-[9px] text-[#8E8E93] font-medium">
                              {msg.dateAfter}
                            </span>
                          </motion.div>
                        )}
                      </React.Fragment>
                    ))}
                  </div>

                  {/* Messages Compose Bar & Bottom Home Indicator */}
                  <div className="bg-[#F9F9FB] dark:bg-[#161618] border-t border-[#D1D1D6] dark:border-[#2C2C2E] px-3.5 pt-2 pb-2">
                    <div className="flex items-center gap-2">
                      {/* Plus icon */}
                      <div className="w-6.5 h-6.5 rounded-full bg-[#E5E5EA] dark:bg-[#2C2C2E] flex items-center justify-center text-[#8E8E93] shrink-0">
                        <Plus className="w-3.5 h-3.5" />
                      </div>

                      {/* Text Input Pill */}
                      <div className="flex-1 h-7 px-3 rounded-full border border-[#D1D1D6] dark:border-[#3A3A3C] bg-white dark:bg-black flex items-center justify-between text-xs text-[#8E8E93]">
                        <span className="text-[10.5px] truncate">
                          {isAmharic ? 'የጽሑፍ መልእክት (SMS)...' : 'Text Message (SMS)...'}
                        </span>
                        <Mic className="w-3.5 h-3.5 text-[#8E8E93] shrink-0" />
                      </div>
                    </div>

                    {/* Bottom Home Swipe Bar */}
                    <div className="w-28 h-1 bg-[#1C1C1E] dark:bg-[#FFFFFF] rounded-full mx-auto mt-2 opacity-35" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          2. WHAT IS NAZAZI SECTION (#how-it-works)
          Clean, editorial explanation of Nazazi with generous breathing room.
          ======================================================== */}
      <section id="how-it-works" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-20">
        <div className="border-t border-dashed border-[#DDD7CF] dark:border-[#2C2825] py-20 sm:py-24">
          <div className="max-w-2xl mx-auto space-y-5">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#24211F] dark:text-[#FAF8F5]">
              {isAmharic ? 'ናዛዚ ምንድነው?' : 'What is Nazazi?'}
            </h2>

            <p className="text-base sm:text-lg text-[#57524E] dark:text-[#C4BDB6] leading-relaxed">
              {isAmharic
                ? '«ናዛዚ» ማለት አጽናኝ ማለት ነው። በየማለዳው ልክ 12:30 ላይ ልብን የሚያጽናኑ እና መንፈስን የሚያድሱ መልእክቶችን ያለ ኢንተርኔት ወይም ስማርት ስልክ በቀጥታ በመደበኛ SMS ወደ ስልክዎ የሚያደርስ ዕለታዊ መንፈሳዊ አገልግሎት ነው።'
                : 'Nazazi means “Comforter.” It is a daily spiritual service that delivers heart-comforting and spirit-refreshing messages directly to your phone via standard SMS every morning—no internet connection or smartphone required.'}
            </p>

            <p className="text-base sm:text-lg text-[#57524E] dark:text-[#C4BDB6] leading-relaxed">
              {isAmharic
                ? 'ምንም አካውንት ወይም የይለፍ ቃል መክፈት ሳያስፈልግ በስልክ ቁጥርዎ ብቻ በቴሌብር ወይም በንግድ ባንክ (CBE) መመዝገብ ይችላሉ፤ ለራስዎ ወይም ለወላጆችዎና ለሚወዷቸው ሰዎችም በስጦታ ማስመዝገብ ይቻላል።'
                : 'You can subscribe in moments using only your phone number via Telebirr or CBE without creating an account or password—either for yourself or as a daily gift for parents and loved ones.'}
            </p>

            <div className="pt-2">
              <a
                href="#pricing"
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#981C00] dark:text-[#E89382] hover:underline"
              >
                <span>{isAmharic ? 'ይመዝገቡ' : 'Subscribe'}</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          3. SUBSCRIPTION PRICING SECTION (#pricing)
          Real plans: 1m (200), 3m (600), 6m (1000 - discount from 1200)
          ======================================================== */}
      <section id="pricing" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-20">
        <div className="border-t border-dashed border-[#DDD7CF] dark:border-[#2C2825] py-20 sm:py-24 space-y-12">
          {/* Section Header */}
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#24211F] dark:text-[#FAF8F5]">
              {isAmharic ? 'የአገልግሎት አማራጮች' : 'Subscription Plans'}
            </h2>
            <p className="text-sm sm:text-base text-[#706A65] dark:text-[#A8A19A] leading-relaxed max-w-xl mx-auto">
              {isAmharic
                ? 'ምንም የተደበቀ ተጨማሪ ክፍያ የለም። ለእርስዎ ወይም ለወዳጅ ዘመድዎ የሚስማማውን የአገልግሎት ጊዜ ይምረጡ።'
                : 'No hidden fees or unexpected charges. Choose the duration that suits you best.'}
            </p>
          </div>

          {/* Registration Deadline Alert (if closed) */}
          {isClosed && (
            <div className="max-w-lg mx-auto p-4 rounded-xl bg-[#FAF4F2] dark:bg-[#251A18] border border-[#E8DCD9] dark:border-[#382622] text-center space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#981C00] dark:text-[#C43214]">
                <Lock className="w-3.5 h-3.5" />
                <span>{isAmharic ? 'የምዝገባ ጊዜ ተጠናቋል' : 'Registration Closed'}</span>
              </div>
              <p className="text-xs text-[#706A65] dark:text-[#A8A19A]">
                {isAmharic
                  ? 'ለዚህ ዙር የተዘጋጀው ምዝገባ ተጠናቋል። የተመዘገቡ አባላት የአባልነት ሁኔታቸውን በስልክ ቁጥር ማየት ይችላሉ።'
                  : 'Registration for this cohort is closed. Members can verify their approval status below.'}
              </p>
              <div>
                <button
                  onClick={() => handleTriggerVerifyModal(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#FFFFFF] dark:bg-[#1D1A18] border border-[#E8E4DF] dark:border-[#2C2825] text-[#24211F] dark:text-[#FAF8F5] cursor-pointer shadow-xs"
                >
                  {isAmharic ? 'የአባልነት ሁኔታዎን ያረጋግጡ' : 'Verify Status'}
                </button>
              </div>
            </div>
          )}

          {/* Pricing Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 max-w-5xl mx-auto items-stretch pt-4">
            {pricingPlans.map((plan) => (
              <div
                key={plan.id}
                className={`relative flex flex-col justify-between p-6 sm:p-7 rounded-2xl transition-colors ${plan.recommended
                  ? 'bg-[#FAF7F2] dark:bg-[#1F1A17] border-2 border-[#981C00] dark:border-[#C43214]'
                  : 'bg-[#FFFFFF] dark:bg-[#181513] border border-[#E4DFD7] dark:border-[#2C2723]'
                  }`}
              >
                <div className="space-y-4">
                  {/* Price Block */}
                  <div className="pt-1 pb-1 space-y-1">
                    {plan.originalPrice ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[#8A847E] dark:text-[#918B84] line-through tabular-nums">
                          {plan.originalPrice} {isAmharic ? 'ብር' : 'ETB'}
                        </span>
                      </div>
                    ) : (
                      <div className="h-5" />
                    )}

                    <div className="flex items-center gap-3.5">
                      <span className="text-3xl sm:text-4xl font-bold text-[#24211F] dark:text-[#FAF8F5] tracking-tight leading-none whitespace-nowrap">
                        {plan.shortTitle}
                      </span>
                      <div
                        className={`flex flex-col items-start gap-1 pl-3 border-l-2 ${plan.recommended
                          ? 'border-[#981C00] dark:border-[#C43214]'
                          : 'border-[#C9C0B5] dark:border-[#4A423B]'
                          }`}
                      >
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-md text-xs sm:text-sm font-bold tabular-nums leading-snug whitespace-nowrap ${plan.recommended
                            ? 'bg-[#981C00]/12 text-[#801600] dark:bg-[#C43214]/25 dark:text-[#FFD8D0]'
                            : 'bg-[#EDE6DD] text-[#24211F] dark:bg-[#2E2824] dark:text-[#FAF8F5]'
                            }`}
                        >
                          {plan.price} {isAmharic ? 'ብር' : 'ETB'}
                        </span>
                        <span className="text-[11px] font-medium text-[#706A65] dark:text-[#A8A19A] pl-0.5 leading-tight whitespace-nowrap">
                          {plan.period}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Features List */}
                  <div className="pt-4 border-t border-[#ECE7E1] dark:border-[#2C2723] space-y-2.5">
                    <p className="text-[11px] font-semibold text-[#706A65] dark:text-[#A8A19A]">
                      {isAmharic ? 'የሚያካትታቸው አገልግሎቶች:' : 'What is included:'}
                    </p>
                    <div className="space-y-2">
                      {plan.features.map((feat) => (
                        <div key={feat} className="flex items-start gap-2 text-xs text-[#24211F] dark:text-[#FAF8F5]">
                          <Check className="w-3.5 h-3.5 text-[#8F2B14] dark:text-[#E89382] shrink-0 mt-0.5 stroke-[2.25]" />
                          <span className="leading-snug">{feat}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Plan Action Button */}
                <div className="pt-6 mt-2">
                  <button
                    onClick={() => handleOpenSubscribe(plan.name, plan.price)}
                    disabled={isClosed}
                    className={`w-full h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold tracking-tight transition-colors cursor-pointer flex items-center justify-center gap-2 ${isClosed
                      ? 'bg-[#EAE5DF] text-[#706A65] cursor-not-allowed'
                      : plan.recommended
                        ? 'bg-[#981C00] hover:bg-[#801800] text-white'
                        : 'bg-[#F2EDE7] hover:bg-[#E7E1D8] dark:bg-[#25201C] dark:hover:bg-[#2F2925] text-[#24211F] dark:text-[#FAF8F5] border border-[#DDD7CE] dark:border-[#352F2B]'
                      }`}
                  >
                    {isClosed ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5" />
                        <span>{isAmharic ? 'ምዝገባ ተጠናቋል' : 'Closed'}</span>
                      </span>
                    ) : (
                      <>
                        <span>{plan.cta}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>


        </div>
      </section>

      {/* ========================================================
          TESTIMONIALS SECTION (#testimonials)
          Clean, minimal moving carousel that pauses on hover
          ======================================================== */}
      <section id="testimonials" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-20">
        <div className="border-t border-dashed border-[#DDD7CF] dark:border-[#2C2825] py-20 sm:py-24 space-y-8">
          {/* Minimal Header */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#24211F] dark:text-[#FAF8F5]">
                {isAmharic ? 'የደንበኞቻችን አስተያየት' : 'Loved by Daily Readers'}
              </h2>
              <p className="text-xs sm:text-sm text-[#706A65] dark:text-[#A8A19A]">
                {isAmharic
                  ? 'በየማለዳው በSMS ከሚደርሳቸው የእግዚአብሔር ቃል ያገኙት ብርታትና ሰላም'
                  : 'Heartfelt words from subscribers who start each day with morning Scripture.'}
              </p>
            </div>

            {/* Compact Star Rating */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[15px] bg-[#FFFFFF] dark:bg-[#1D1A18] border border-[#E8E4DF] dark:border-[#2C2825] shadow-2xs self-start sm:self-auto shrink-0">
              <div className="flex items-center text-amber-500">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                ))}
              </div>
              <span className="text-xs font-bold text-[#24211F] dark:text-[#FAF8F5]">4.9 / 5</span>
            </div>
          </div>

          {/* Moving Carousel (Marquee) with Gradient Side Masks */}
          <div className="relative overflow-hidden -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-2">
            {/* Left Edge Gradient Fade */}
            <div className="pointer-events-none absolute left-0 top-0 bottom-0 w-12 sm:w-24 bg-gradient-to-r from-[#FAF8F5] dark:from-[#141211] to-transparent z-10" />

            {/* Moving Track - Duplicated for infinite continuous loop */}
            <div className="animate-marquee flex items-stretch gap-4 sm:gap-6 py-2 cursor-grab active:cursor-grabbing">
              {[...testimonials, ...testimonials].map((item, index) => (
                <div
                  key={`${item.id}-${index}`}
                  className="w-[320px] sm:w-[380px] shrink-0 rounded-[15px] bg-[#FFFFFF] dark:bg-[#1D1A18] border border-[#E8E4DF] dark:border-[#2C2825] p-6 sm:p-7 flex flex-col justify-between gap-5 shadow-2xs hover:border-[#981C00]/40 dark:hover:border-[#C43214]/40 hover:shadow-sm transition-all duration-200"
                >
                  {/* Quote & Verse with Uncluttered Editorial Typography */}
                  <div className="space-y-3.5">
                    <p className="text-sm text-[#24211F] dark:text-[#FAF8F5] leading-relaxed">
                      {item.quote}
                    </p>

                    <div className="text-xs font-medium text-[#981C00] dark:text-[#E89382]">
                      — {item.favoriteVerse}
                    </div>
                  </div>

                  {/* Clean, Grounded Author Attribution */}
                  <div className="pt-4 border-t border-dashed border-[#DDD7CF] dark:border-[#2C2825] flex items-center gap-3">
                    <div className="w-8 h-8 rounded-[15px] bg-[#FAF4F2] dark:bg-[#2A1D1A] text-[#981C00] dark:text-[#E89382] border border-[#E8DCD9] dark:border-[#3A2420] flex items-center justify-center font-bold text-xs shrink-0">
                      {item.avatarInitials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-semibold text-[#24211F] dark:text-[#FAF8F5] truncate">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-[#706A65] dark:text-[#A8A19A] truncate">
                        {item.role} • {item.city}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Right Edge Gradient Fade */}
            <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-12 sm:w-24 bg-gradient-to-l from-[#FAF8F5] dark:from-[#141211] to-transparent z-10" />
          </div>

          {/* Micro pause indicator */}
          <div className="text-center pt-1">
            <span className="text-[10.5px] text-[#706A65]/70 dark:text-[#A8A19A]/70">
              {isAmharic ? '• ለማንበብ ካርዱ ላይ ይጫኑ' : '• Hover over any card to pause'}
            </span>
          </div>
        </div>
      </section>

      {/* ========================================================
          5. FAQ SECTION (#faq)
          Clean, accessible accordion with keyboard navigation.
          ======================================================== */}
      <section id="faq" className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-20">
        <div className="border-t border-dashed border-[#DDD7CF] dark:border-[#2C2825] py-20 sm:py-24 space-y-8">
          <div className="text-center space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#981C00] dark:text-[#C43214]">
              FAQ
            </p>
            <h2 className="text-3xl font-bold tracking-tight text-[#24211F] dark:text-[#FAF8F5]">
              {isAmharic ? 'ተደጋግመው የሚጠየቁ ጥያቄዎች' : 'Frequently Asked Questions'}
            </h2>
          </div>

          <div className="space-y-3">
            {faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="rounded-[15px] border border-[#E8E4DF] dark:border-[#2C2825] bg-[#FFFFFF] dark:bg-[#1D1A18] overflow-hidden"
                >
                  <button
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full p-4 sm:p-5 text-left flex items-center justify-between text-sm font-bold text-[#24211F] dark:text-[#FAF8F5] cursor-pointer hover:bg-[#FAF8F5] dark:hover:bg-[#25221F] transition-colors"
                  >
                    <span className="pr-4 leading-snug">{faq.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#706A65] dark:text-[#A8A19A] shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''
                        }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 sm:px-5 pb-5 pt-1 text-xs sm:text-sm text-[#706A65] dark:text-[#A8A19A] leading-relaxed border-t border-dashed border-[#DDD7CF]/70 dark:border-[#2C2825]/70">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ========================================================
          7. MODAL REGISTRATION & VERIFICATION DIALOGS
          Kept fully functional with existing application logic.
          ======================================================== */}
      <SubscribeModal
        isOpen={isSubscribeModalOpen}
        onClose={() => setIsSubscribeModalOpen(false)}
        initialPlan={selectedPlanForSubscribe}
        onOpenVerifyModal={() => handleTriggerVerifyModal(null)}
        onSuccess={(sub) => {
          if (onOpenVerifyModal) {
            onOpenVerifyModal(sub);
          } else {
            setVerifySubmission(sub);
            setLocalVerifyModalOpen(true);
          }
        }}
      />

      {/* Phone Number Verification Status Popup Modal */}
      {!onOpenVerifyModal && (
        <SubscriptionStatusModal
          isOpen={localVerifyModalOpen}
          onClose={handleCloseVerify}
          submission={verifySubmission}
          onResubmit={() => setIsSubscribeModalOpen(true)}
        />
      )}
    </div>
  );
};
