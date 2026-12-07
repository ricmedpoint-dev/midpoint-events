import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Calendar, MapPin, Clock, User, MessageCircle, Heart, Send, Trash, Settings, Grid3X3, Search, Share2, GraduationCap, Globe, Compass, Users, CalendarClock, Check, ExternalLink, Navigation, Image, Mic, Play, Coins, BookOpen, UserCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import PlaceholderImage from '../components/PlaceholderImage';
import RegisterModal from '../components/RegisterModal';
import EnquiryModal from '../components/EnquiryModal';
import ExhibitorAdminModal, { SPONSOR_TYPES } from '../components/ExhibitorAdminModal';
import ExhibitorDetailModal from '../components/ExhibitorDetailModal';
import TierSettingsModal from '../components/TierSettingsModal';
import FloorPlanBuilder from '../components/FloorPlanBuilder';
import FloorPlanViewer from '../components/FloorPlanViewer';
import CountriesModal from '../components/CountriesModal';
import ExhibitorsListModal from '../components/ExhibitorsListModal';
import GalleryAdminModal from '../components/GalleryAdminModal';
import SpeakerAdminModal from '../components/SpeakerAdminModal';
import ScheduleAdminModal from '../components/ScheduleAdminModal';
import '../styles/Exhibitors.css';
import { 
  getEventBySlug, toggleLike, checkIfLiked, addComment, 
  subscribeToComments, deleteComment, getExhibitorsByEvent, getFloorPlan,
  updateEventStats, updateEventGallery, updateEventSpeakers 
} from '../firebase/firestore';
import { normalizeColor, findMatchingTier } from '../utils/color';
import { getNormalizedCountry } from '../utils/countries';

const DEFAULT_TIERS = [
  { id: 'main', label: 'Main Sponsor', color: '#1d7dcc' },
  { id: 'strategic', label: 'Strategic Partner/s', color: '#1d7dcc' },
  { id: 'platinum', label: 'Platinum Sponsor/s', color: '#E5E4E2' },
  { id: 'gold', label: 'Gold Sponsor/s', color: '#FFD700' },
  { id: 'silver', label: 'Silver Sponsor/s', color: '#C0C0C0' },
  { id: 'bronze', label: 'Bronze Sponsor/s', color: '#CD7F32' },
  { id: 'others', label: 'Others / Participations', color: '#f0f0f0' }
];

const WHY_ATTEND_DEFAULTS = [
  { icon: 'GraduationCap', title: 'Meet Top Universities', desc: 'Connect with prestigious institutions from around the world', bg: '#EEF2FF' },
  { icon: 'Coins', title: 'Scholarship Opportunities', desc: 'Discover financial aid and scholarship programs available', bg: '#FEF3C7' },
  { icon: 'Compass', title: 'Career Guidance', desc: 'Get expert counseling on career paths and academic planning', bg: '#ECFDF5' },
  { icon: 'Users', title: 'Networking', desc: 'Build connections with educators, students, and industry leaders', bg: '#FDF2F8' },
];

const DEFAULT_SCHEDULE = [];

const fallbackEvents = [
  { id: 'gcc-exhibition-2024', slug: 'gcc-exhibition-2024', title: 'GCC Exhibition 2024', language: 'English / Arabic', date: '25 - 27 September 2024', location: 'Manarat, Al Saadiyat, UAE', image: '/events/gcc-exhibition-2024.png', description: 'The GCC Exhibition for Education and Training is a prominent annual event designed to provide students with a comprehensive platform to explore educational opportunities and make informed decisions about their future.' },
  { id: 'gcc-exhibition-rak', slug: 'gcc-exhibition-rak', title: 'GCC Exhibition RAK', language: 'English / Arabic', date: '28 - 29 October 2025', location: 'RAK Exhibition Center, UAE', image: '/events/gcc-exhibition-rak.png', description: 'Join us for the GCC Exhibition RAK, where leading educational institutions from the region and beyond gather to showcase their programs.' },
  { id: 'iue-riyadh', slug: 'iue-riyadh', title: 'International University Expo', language: 'English / Arabic', date: 'January 2025', location: 'Riyadh, Saudi Arabia', image: '/events/iue-riyadh.png', description: 'The International University Expo in Riyadh brings together top universities from around the world.' },
  { id: 'gcc-al-ain', slug: 'gcc-al-ain', title: 'GCC Exhibition Al Ain', language: 'English / Arabic', date: '28 - 29 April 2025', location: 'ADNEC Al Ain, UAE', image: '/events/gcc-al-ain.png', description: 'Experience the latest in education and training at the GCC Exhibition Al Ain.' },
];

function parseEventDate(dateStr) {
  if (!dateStr) return null;
  try {
    // Extracts the first day if a range (e.g., "25 - 27 September" -> "25 September")
    const cleaned = dateStr.replace(/(\d+)\s*-\s*(\d+)/, '$1');
    const d = new Date(cleaned);
    return isNaN(d.getTime()) ? null : d;
  } catch { return null; }
}

function parseEventEndDate(dateStr) {
  if (!dateStr) return null;
  try {
    // Extracts the last day if a range (e.g., "25 - 27 September" -> "27 September")
    let target = dateStr;
    if (dateStr.includes('-')) {
      const parts = dateStr.split('-');
      const startPart = parts[0].trim();
      const endPart = parts[1].trim();
      // If endPart is just a number, combine with month/year from startPart or vice versa
      if (/^\d+$/.test(endPart)) {
        target = startPart.replace(/^\d+/, endPart);
      } else {
        target = endPart;
      }
    }
    const d = new Date(target);
    if (isNaN(d.getTime())) return null;
    // Set to end of day
    d.setHours(23, 59, 59, 999);
    return d;
  } catch { return null; }
}

function useCountdown(startDate, endDate) {
  const [countdown, setCountdown] = useState({ 
    days: 0, hours: 0, minutes: 0, seconds: 0, 
    isLive: false, isEnded: false 
  });

  useEffect(() => {
    const tick = () => {
      const now = new Date().getTime();
      
      // Check if ended
      if (endDate && now > endDate.getTime()) {
        setCountdown(prev => ({ ...prev, isEnded: true, isLive: false }));
        return;
      }

      // Check if live
      if (startDate && now > startDate.getTime()) {
        setCountdown(prev => ({ ...prev, isLive: true, isEnded: false }));
        return;
      }

      // Calculate upcoming
      if (!startDate) {
        setCountdown(prev => ({ ...prev, isEnded: true }));
        return;
      }

      const diff = startDate.getTime() - now;
      if (diff <= 0) {
        setCountdown(prev => ({ ...prev, isLive: true }));
        return;
      }

      setCountdown({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
        minutes: Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)),
        seconds: Math.floor((diff % (1000 * 60)) / 1000),
        isLive: false,
        isEnded: false,
      });
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startDate, endDate]);

  return countdown;
}

function useAnimatedCounter(target, duration = 1500) {
  const [value, setValue] = useState(0);
  const [started, setStarted] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!started || !target) return;
    let start = null;
    const animate = (ts) => {
      if (!start) start = ts;
      const progress = Math.min((ts - start) / duration, 1);
      setValue(Math.floor(progress * target));
      if (progress < 1) ref.current = requestAnimationFrame(animate);
    };
    ref.current = requestAnimationFrame(animate);
    return () => { if (ref.current) cancelAnimationFrame(ref.current); };
  }, [started, target, duration]);
  return { value, triggerStart: () => setStarted(true) };
}

export default function EventDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAdmin } = useAuth();
  
  const initialEvent = location.state?.event ? {
    ...location.state.event,
    eventColor: normalizeColor(location.state.event.eventColor)
  } : null;
  const [event, setEvent] = useState(initialEvent);
  const [loading, setLoading] = useState(!location.state?.event);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [showEnquiryModal, setShowEnquiryModal] = useState(false);
  const [showExhibitorAdminModal, setShowExhibitorAdminModal] = useState(false);
  const [showExhibitorDetailModal, setShowExhibitorDetailModal] = useState(false);
  const [showTierSettingsModal, setShowTierSettingsModal] = useState(false);
  const [showFloorPlanBuilder, setShowFloorPlanBuilder] = useState(false);
  const [showFloorPlanViewer, setShowFloorPlanViewer] = useState(false);
  const [hasFloorPlan, setHasFloorPlan] = useState(false);
  const [floorPlanLoading, setFloorPlanLoading] = useState(true);
  const [showCountriesModal, setShowCountriesModal] = useState(false);
  const [showExhibitorsModal, setShowExhibitorsModal] = useState(false);
  const [showGalleryModal, setShowGalleryModal] = useState(false);
  const [showSpeakerModal, setShowSpeakerModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [activeScheduleDay, setActiveScheduleDay] = useState(0);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [lightboxImage, setLightboxImage] = useState(null);
  const [expandedSpeaker, setExpandedSpeaker] = useState(null);
  const [selectedExhibitor, setSelectedExhibitor] = useState(null);
  const [exhibitors, setExhibitors] = useState([]);
  const [exhibitorsLoading, setExhibitorsLoading] = useState(true);
  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(event?.likesCount || 0);
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [guestName, setGuestName] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [activeScheduleTrack, setActiveScheduleTrack] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showShareToast, setShowShareToast] = useState(false);

  const overviewRef = useRef(null);
  const exhibitorsRef = useRef(null);
  const scheduleRef = useRef(null);
  const speakersRef = useRef(null);
  const galleryRef = useRef(null);
  const commentsRef = useRef(null);
  const statsRef = useRef(null);
  const tabsRef = useRef(null);

  const [guestId] = useState(() => {
    let id = localStorage.getItem('midpoint_guest_id');
    if (!id) { id = 'guest-' + Math.random().toString(36).substr(2, 9); localStorage.setItem('midpoint_guest_id', id); }
    return id;
  });

  const eventColor = normalizeColor(event?.eventColor, '#E31E24');
  
  const startDate = useMemo(() => parseEventDate(event?.date), [event?.date]);
  const endDate = useMemo(() => parseEventEndDate(event?.date), [event?.date]);
  const countdown = useCountdown(startDate, endDate);
  const whyAttend = useMemo(() => event?.highlights || WHY_ATTEND_DEFAULTS, [event?.highlights]);

  // Unified Schedule Logic
  const scheduleData = useMemo(() => {
    if (!event?.schedule) return { tracks: {}, activeTrack: '', isMultiTrack: false };
    
    if (Array.isArray(event.schedule)) {
      // Old format
      return { 
        tracks: { 'Exhibition': event.schedule }, 
        activeTrack: 'Exhibition',
        isMultiTrack: false 
      };
    }
    
    // New format (object)
    const tracks = event.schedule;
    const trackNames = Object.keys(tracks);
    
    // Check if it's the new nested structure { days, color } or old [ days ]
    const normalizedTracks = {};
    trackNames.forEach(name => {
      const data = tracks[name];
      if (Array.isArray(data)) {
        normalizedTracks[name] = { days: data, color: event?.scheduleSettings?.color || eventColor || '#E31E24' };
      } else {
        normalizedTracks[name] = data;
      }
    });

    return { 
      tracks: normalizedTracks, 
      activeTrack: activeScheduleTrack || trackNames[0] || '',
      isMultiTrack: trackNames.length > 1
    };
  }, [event?.schedule, activeScheduleTrack, event?.scheduleSettings, eventColor]);

  const schedule = useMemo(() => {
    // For the day selector, we'll use the first track as a reference for the number of days
    const firstTrackName = Object.keys(scheduleData.tracks)[0];
    const raw = scheduleData.tracks[firstTrackName]?.days || [];
    if (raw.length > 0 && !raw[0].items) {
      return [{
        dayTitle: 'Day 1 - Highlights',
        date: event?.date || '',
        items: raw
      }];
    }
    return raw;
  }, [scheduleData, event?.date]);

  useEffect(() => {
    if (scheduleData.activeTrack && !activeScheduleTrack) {
      setActiveScheduleTrack(scheduleData.activeTrack);
    }
  }, [scheduleData.activeTrack]);

  // Stats with animated counters
  const exhibitingPartners = useMemo(() => exhibitors.filter(e => e.isExhibitor !== false), [exhibitors]);
  
  const uniqueCountries = useMemo(() => {
    const normalizedCountries = exhibitingPartners
      .map(e => (e.country ? getNormalizedCountry(e.country) : ''))
      .filter(Boolean);
    return [...new Set(normalizedCountries)].length;
  }, [exhibitingPartners]);

  const statExhibitors = useAnimatedCounter(exhibitingPartners.length || (event?.stats?.exhibitors || 0));
  const statCountries = useAnimatedCounter(uniqueCountries || (event?.stats?.countries || 0));
  const statVisitors = useAnimatedCounter(event?.stats?.visitors || 5000);

  // Intersection observer for stats animation
  useEffect(() => {
    if (!statsRef.current) return;
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        statExhibitors.triggerStart();
        statCountries.triggerStart();
        statVisitors.triggerStart();
        obs.disconnect();
      }
    }, { threshold: 0.3 });
    obs.observe(statsRef.current);
    return () => obs.disconnect();
  }, [exhibitors.length, event?.stats]);

  // Scroll-reveal animations
  useEffect(() => {
    const revealEls = document.querySelectorAll('.scroll-reveal');
    if (!revealEls.length) return;
    const obs = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('revealed');
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1 });
    revealEls.forEach(el => obs.observe(el));
    return () => obs.disconnect();
  }, [event]);

  // Scroll-spy for tabs
  useEffect(() => {
    const sections = [
      { ref: overviewRef, id: 'overview' },
      { ref: exhibitorsRef, id: 'exhibitors' },
      { ref: scheduleRef, id: 'schedule' },
      { ref: speakersRef, id: 'speakers' },
      { ref: galleryRef, id: 'gallery' },
      { ref: commentsRef, id: 'comments' },
    ];
    const obs = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const s = sections.find(s => s.ref.current === entry.target);
          if (s) setActiveTab(s.id);
        }
      });
    }, { threshold: 0.2, rootMargin: '-80px 0px -60% 0px' });
    sections.forEach(s => { if (s.ref.current) obs.observe(s.ref.current); });
    return () => obs.disconnect();
  }, [event]);

  const scrollToSection = (id) => {
    const refs = { 
      overview: overviewRef, 
      exhibitors: exhibitorsRef, 
      schedule: scheduleRef, 
      speakers: speakersRef,
      gallery: galleryRef,
      comments: commentsRef 
    };
    refs[id]?.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setActiveTab(id);
  };

  const loadEventData = async (isInitial = false) => {
    if (isInitial) setLoading(true);
    try {
      const data = await getEventBySlug(slug);
      if (data) { 
        setEvent({ ...data, eventColor: normalizeColor(data.eventColor) }); 
        setLikesCount(data.likesCount || 0); 
      }
      else { 
        const fb = fallbackEvents.find(e => e.slug === slug); 
        if (fb) setEvent({ ...fb, eventColor: normalizeColor(fb.eventColor) }); 
      }
    } catch (err) {
      console.warn('Using fallback data:', err.message);
      const fb = fallbackEvents.find(e => e.slug === slug);
      if (fb) setEvent({ ...fb, eventColor: normalizeColor(fb?.eventColor) });
    } finally { setLoading(false); }
  };

  useEffect(() => {
    // If we have an initial event passed via state (e.g. from Home or Events directory),
    // we use it to immediately render the page for great UX.
    // However, we still fetch the fresh document from the server in the background
    // to check for latest details and resolve to the 'events' collection document if one exists.
    const isInitial = !event || event.slug !== slug;
    loadEventData(isInitial);
  }, [slug]);

  // Disable body scroll when event detail is open
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  const fetchExhibitors = async () => {
    if (!event?.id) return;
    try { const data = await getExhibitorsByEvent(event.id); setExhibitors(data); }
    catch (err) { console.error("Failed to fetch exhibitors", err); }
    finally { setExhibitorsLoading(false); }
  };
  useEffect(() => { fetchExhibitors(); }, [event?.id]);

  const checkFloorPlan = async () => {
    if (!event?.id) return;
    setFloorPlanLoading(true);
    try { const fp = await getFloorPlan(event.id); setHasFloorPlan(!!fp && (fp.booths?.length > 0)); }
    catch (err) { console.error('Failed to check floor plan', err); }
    finally { setFloorPlanLoading(false); }
  };
  useEffect(() => { checkFloorPlan(); }, [event?.id]);

  // Filter exhibitors by search
  const filteredExhibitors = searchQuery.trim()
    ? exhibitors.filter(ex => ex.name?.toLowerCase().includes(searchQuery.toLowerCase()))
    : exhibitors;

  const groupedExhibitors = useMemo(() => {
    const activeTiers = (event?.sponsorTiers && event.sponsorTiers.length > 0)
      ? event.sponsorTiers
      : DEFAULT_TIERS;
    const assignedIds = new Set();

    const groups = activeTiers.reduce((acc, tier) => {
      const list = filteredExhibitors.filter(ex => {
        if (assignedIds.has(ex.id)) return false;
        const matched = findMatchingTier([tier], ex.sponsorType);
        if (matched) {
          assignedIds.add(ex.id);
          return true;
        }
        return false;
      });
      if (list.length > 0) acc.push({ type: tier.label, list, tierId: tier.id, color: normalizeColor(tier.color, '#f0f0f0') });
      return acc;
    }, []);

    // Catch-all for custom "Others (Please specify)" or exhibitors from renamed/removed tiers
    const unmatched = filteredExhibitors.filter(ex => !assignedIds.has(ex.id));
    if (unmatched.length > 0) {
      const customGroups = unmatched.reduce((acc, ex) => {
        const label = (ex.sponsorType === 'Others (Please specify)' && ex.otherSponsorType?.trim())
          ? ex.otherSponsorType.trim()
          : (ex.sponsorType || 'Others');
        if (!acc[label]) acc[label] = [];
        acc[label].push(ex);
        return acc;
      }, {});
      Object.entries(customGroups).forEach(([label, list], idx) => {
        groups.push({ type: label, list, tierId: `other-${idx}`, color: '#f0f0f0' });
      });
    }

    return groups;
  }, [event?.sponsorTiers, filteredExhibitors]);

  const getGroupTitle = (type, count) => {
    if (type.startsWith('Others')) return 'Others';
    let base = type.replace(/\/s$/, '').split(' (')[0];
    if (count > 1) {
      if (base.endsWith('Partner')) return base + 's';
      if (base.endsWith('Sponsor')) return base + 's';
      return base;
    }
    return base;
  };

  const getContrastColor = (hex) => {
    if (!hex) return '#333';
    const c = hex.startsWith('#') ? hex.slice(1) : hex;
    if (c.length !== 6) return '#333';
    const r = parseInt(c.slice(0, 2), 16), g = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 > 155 ? '#333' : '#fff';
  };

  // Social effects
  useEffect(() => {
    const uid = user?.uid || guestId;
    if (event?.id && uid) checkIfLiked(event.id, uid).then(setLiked);
  }, [event?.id, user?.uid, guestId]);

  useEffect(() => {
    if (event?.id) { const unsub = subscribeToComments(event.id, setComments); return () => unsub(); }
  }, [event?.id]);

  const handleLike = async () => {
    const uid = user?.uid || guestId;
    if (!uid) return;
    const prev = liked, prevC = likesCount;
    setLiked(!prev); setLikesCount(c => prev ? c - 1 : c + 1);
    try { await toggleLike(event.id, uid); }
    catch (err) { setLiked(prev); setLikesCount(prevC); }
  };

  const handleComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim() || isSubmittingComment) return;
    if (!user && !guestName.trim()) { alert("Please provide your name to comment."); return; }
    setIsSubmittingComment(true);
    try {
      await addComment(event.id, {
        userId: user?.uid || guestId, userName: user?.name || guestName.trim() || 'Visitor',
        userPhoto: user?.photoURL || null, text: newComment.trim(), isGuest: !user
      });
      setNewComment('');
    } catch { alert("Failed to add comment."); }
    finally { setIsSubmittingComment(false); }
  };

  const handleDeleteComment = async (commentId) => {
    if (!window.confirm("Delete this comment?")) return;
    try { await deleteComment(commentId, event.id); } catch { alert("Failed to delete comment."); }
  };

  const handleShare = async () => {
    const url = window.location.href;
    const title = event?.title || 'Event';
    if (navigator.share) {
      try { await navigator.share({ title, text: `Check out ${title}!`, url }); } catch {}
    } else {
      try { await navigator.clipboard.writeText(url); setShowShareToast(true); setTimeout(() => setShowShareToast(false), 2500); } catch {}
    }
  };

  const handleEditVisitors = async () => {
    const currentVisitors = event?.stats?.visitors || 5000;
    const newCount = window.prompt(`Update Visitor Count for ${event?.title}:`, currentVisitors);
    
    if (newCount !== null && !isNaN(newCount) && newCount !== "") {
      try {
        const parsedCount = parseInt(newCount);
        // Optimistic update
        setEvent(prev => ({
          ...prev,
          stats: {
            ...(prev?.stats || {}),
            visitors: parsedCount
          }
        }));

        await updateEventStats(event.id, event._collection || 'events', parsedCount);
        
        // Final refresh of data from server to ensure sync
        await loadEventData(false);
        alert("Visitor count updated successfully!");
      } catch (err) {
        console.error("Update failed:", err);
        alert("Failed to update visitor count. Document might not exist or permissions issue.");
        // Revert on failure
        loadEventData(false);
      }
    }
  };

  if (loading) return <div className="loading-state">Loading...</div>;
  if (!event) return <div className="error-state">Event not found.</div>;


  return (
    <div className="event-detail-page">
      
      {/* ═══ HERO BANNER ═══ */}
      <div className="hub-hero">
        <button className="back-btn" onClick={() => navigate(-1)} aria-label="Go back"><ChevronLeft size={24} /></button>
        
        {/* Countdown Timer */}
        <div className="countdown-overlay">
          {countdown.isEnded ? (
            <div className="countdown-ended" style={{ borderColor: 'rgba(255,255,255,0.1)' }}>
              <CalendarClock size={16} /> Event Ended
            </div>
          ) : countdown.isLive ? (
            <div className="countdown-ended" style={{ borderColor: 'rgba(255,255,255,0.2)' }}>
              <div className="live-dot" style={{ background: '#4ADE80' }} /> Event Started
            </div>
          ) : (
            <>
              <div className="countdown-digit-card"><span className="countdown-number">{String(countdown.days).padStart(2,'0')}</span><span className="countdown-label">Days</span></div>
              <span className="countdown-separator">:</span>
              <div className="countdown-digit-card"><span className="countdown-number">{String(countdown.hours).padStart(2,'0')}</span><span className="countdown-label">Hours</span></div>
              <span className="countdown-separator">:</span>
              <div className="countdown-digit-card"><span className="countdown-number">{String(countdown.minutes).padStart(2,'0')}</span><span className="countdown-label">Min</span></div>
              <span className="countdown-separator">:</span>
              <div className="countdown-digit-card"><span className="countdown-number">{String(countdown.seconds).padStart(2,'0')}</span><span className="countdown-label">Sec</span></div>
            </>
          )}
        </div>

        {event.mediaUrl || event.image ? (
          <img src={event.mediaUrl || event.image} alt={event.title} className="hub-hero-img" />
        ) : (
          <PlaceholderImage height="100%" label={event.title} />
        )}
        <div className="hub-hero-gradient" />
        <div className="hub-hero-content">
          {event.language && <span className="hub-hero-badge" style={{ backgroundColor: eventColor }}>{event.language}</span>}
          <h1 className="hub-hero-title">{event.title}</h1>
          <div className="hub-hero-meta">
            <div className="hub-meta-pill"><Calendar size={14} /> {event.date}</div>
            <div className="hub-meta-pill"><MapPin size={14} /> {event.location}</div>
            {event.eventTime && <div className="hub-meta-pill"><Clock size={14} /> {event.eventTime}</div>}
          </div>
        </div>
      </div>

      {/* ═══ STATS BAR ═══ */}
      <div className="hub-stats-bar-wrapper" ref={statsRef}>
        <div className="hub-stats-bar">
          <div className={`hub-stat-card ${statExhibitors.value > 0 ? 'clickable' : ''}`} onClick={statExhibitors.value > 0 ? () => setShowExhibitorsModal(true) : null}>
            <div className="hub-stat-icon"><GraduationCap size={18} color="white" /></div>
            <div className="hub-stat-number">
              {exhibitorsLoading ? <div className="loading-spinner-mini" style={{ borderTopColor: eventColor }} /> : `${statExhibitors.value}+`}
            </div>
            <div className="hub-stat-label">Partners & Exhibitors</div>
            {!exhibitorsLoading && statExhibitors.value > 0 && <div className="hub-stat-hint" style={{ background: eventColor }}>View All</div>}
          </div>
          <div className={`hub-stat-card ${statCountries.value > 0 ? 'clickable' : ''}`} onClick={statCountries.value > 0 ? () => setShowCountriesModal(true) : null}>
            <div className="hub-stat-icon"><Globe size={18} color="white" /></div>
            <div className="hub-stat-number">
              {exhibitorsLoading ? <div className="loading-spinner-mini" style={{ borderTopColor: eventColor }} /> : `${statCountries.value}+`}
            </div>
            <div className="hub-stat-label">Countries</div>
            {!exhibitorsLoading && statCountries.value > 0 && <div className="hub-stat-hint" style={{ background: eventColor }}>View List</div>}
          </div>
          <div className={`hub-stat-card ${isAdmin ? 'clickable admin-editable' : ''}`} onClick={isAdmin ? handleEditVisitors : null}>
            <div className="hub-stat-icon"><Users size={18} color="white" /></div>
            <div className="hub-stat-number">
              {loading ? <div className="loading-spinner-mini" style={{ borderTopColor: eventColor }} /> : (statVisitors.value > 999 ? `${(statVisitors.value / 1000).toFixed(0)}K+` : `${statVisitors.value}+`)}
            </div>
            <div className="hub-stat-label">Visitors</div>
            {isAdmin && <div className="hub-stat-hint" style={{ background: eventColor }}>Edit</div>}
          </div>
        </div>
      </div>

      <CountriesModal 
        isOpen={showCountriesModal} 
        onClose={() => setShowCountriesModal(false)}
        exhibitors={exhibitors}
        eventColor={eventColor}
      />

      <ExhibitorsListModal
        isOpen={showExhibitorsModal}
        onClose={() => setShowExhibitorsModal(false)}
        exhibitors={exhibitors}
        eventColor={eventColor}
        sponsorTiers={event?.sponsorTiers || DEFAULT_TIERS}
      />

      {/* ═══ STICKY TABS ═══ */}
      <div className="hub-tabs-wrapper" ref={tabsRef}>
        <div className="hub-tabs">
          {[
            { id: 'overview', label: 'Overview', icon: <Compass size={15} /> },
            { id: 'exhibitors', label: 'Partners & Exhibitors', icon: <GraduationCap size={15} />, count: exhibitors.length },
            { id: 'schedule', label: 'Schedule', icon: <CalendarClock size={15} /> },
            { id: 'speakers', label: 'Speakers', icon: <Mic size={15} />, count: event?.speakers?.length || 0 },
            { id: 'gallery', label: 'Gallery', icon: <Image size={15} />, count: event?.gallery?.length || 0 },
            { id: 'comments', label: 'Comments', icon: <MessageCircle size={15} />, count: comments.length },
          ].map(tab => (
            <button key={tab.id} className={`hub-tab ${activeTab === tab.id ? 'active' : ''}`}
              style={{ '--active-color': eventColor }}
              onClick={() => scrollToSection(tab.id)}>
              {tab.icon} {tab.label}
              {tab.count > 0 && <span className="hub-tab-count">{tab.count}</span>}
            </button>
          ))}
        </div>
      </div>

      {/* ═══ CONTENT AREA ═══ */}
      <div className="hub-content-area">

        {/* ── OVERVIEW SECTION ── */}
        <div className="hub-section scroll-reveal" ref={overviewRef} id="section-overview">
          <h2 className="hub-section-title"><Compass size={20} className="title-icon" /> About This Event</h2>
          <div className="hub-description">
            {event.description ? event.description.split('\n').map((line, i) => <p key={i}>{line}</p>) : <p>No description available.</p>}
          </div>

          {/* ── LOCATION INFOGRAPHIC ── */}
          {event.location && (
            <div className="location-infographic">
              <h3 className="hub-section-title" style={{ fontSize: '1.1rem' }}>
                <MapPin size={20} className="title-icon" /> Event Location
              </h3>
              <div className="location-card">
                <div className="location-map-container">
                  <iframe
                    title="Event Location Map"
                    width="100%"
                    height="100%"
                    style={{ border: 0, borderRadius: '16px 16px 0 0' }}
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    src={`https://www.google.com/maps/embed/v1/place?key=AIzaSyBFw0Qbyq9zTFTd-tUY6dZWTgaQzuU17R8&q=${encodeURIComponent(event.location)}&zoom=14&maptype=roadmap`}
                    allowFullScreen
                  />
                  <div className="location-map-overlay" />
                </div>

                <div className="location-details">
                  <div className="location-info-row">
                    <div className="location-icon-circle" style={{ background: `${eventColor}15`, color: eventColor }}>
                      <MapPin size={20} />
                    </div>
                    <div className="location-text">
                      <div className="location-venue-name">{event.venue || event.location.split(',')[0]}</div>
                      <div className="location-address">{event.location}</div>
                    </div>
                  </div>

                  {event.date && (
                    <div className="location-info-row">
                      <div className="location-icon-circle" style={{ background: `${eventColor}15`, color: eventColor }}>
                        <Calendar size={20} />
                      </div>
                      <div className="location-text">
                        <div className="location-venue-name">{event.date}</div>
                        {event.eventTime && <div className="location-address">{event.eventTime}</div>}
                      </div>
                    </div>
                  )}

                  <a
                    className="location-maps-btn"
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ background: eventColor }}
                  >
                    <Navigation size={18} />
                    Show in Google Maps
                    <ExternalLink size={14} />
                  </a>
                </div>
              </div>
            </div>
          )}

          <h3 className="hub-section-title" style={{ fontSize: '1.1rem' }}>Why Attend?</h3>
          <div className="why-attend-grid">
            {whyAttend.map((item, i) => {
              const getIcon = (iconName) => {
                const icons = {
                  GraduationCap: <GraduationCap size={24} />,
                  Coins: <Coins size={24} />,
                  Compass: <Compass size={24} />,
                  Users: <Users size={24} />,
                  Handshake: <Users size={24} />
                };
                if (icons[iconName]) return icons[iconName];
                return <span style={{ fontSize: '24px' }}>{iconName}</span>;
              };

              return (
                <div key={i} className="why-card">
                  <div className="why-card-icon" style={{ background: `${eventColor}10`, color: eventColor }}>
                    {getIcon(item.icon)}
                  </div>
                  <div className="why-card-title">{item.title}</div>
                  <div className="why-card-desc">{item.desc || item.description}</div>
                </div>
              );
            })}
          </div>

          <div className="hub-quick-actions">
            {hasFloorPlan && (
              <button className="hub-action-btn" style={{ background: eventColor }} onClick={() => setShowFloorPlanViewer(true)}>
                <Grid3X3 size={16} /> View Floor Plan
              </button>
            )}
            <button className="hub-action-btn secondary" onClick={() => setShowRegisterModal(true)}>
              <User size={16} /> Register Now
            </button>
          </div>
        </div>

        {/* ── EXHIBITORS SECTION ── */}
        <div className="hub-section scroll-reveal" ref={exhibitorsRef} id="section-exhibitors">
          <h2 className="hub-section-title"><GraduationCap size={20} className="title-icon" /> Partners and Exhibitors</h2>

          {isAdmin && (
            <div className="admin-manage-exhibitors">
              <div className="admin-manage-title"><User size={18} /><span>Admin: Manage Exhibitors</span></div>
              <div className="admin-action-btns">
                <button className="btn-admin-add" onClick={() => { setSelectedExhibitor(null); setShowExhibitorAdminModal(true); }}><Send size={14} /><span>Add</span></button>
                <button className="btn-admin-add" onClick={() => setShowTierSettingsModal(true)} style={{ background: '#f8fafc', color: '#64748b', border: '1px solid #e2e8f0' }}><Settings size={14} /><span>Tiers</span></button>
                <button className="btn-admin-add" onClick={() => setShowFloorPlanBuilder(true)} style={{ background: '#f0f4ff', color: '#3B82F6', border: '1px solid #dbeafe' }}><Grid3X3 size={14} /><span>Floor Plan</span></button>
              </div>
            </div>
          )}

          {/* Search Bar */}
          {exhibitors.length > 0 && (
            <div className="exhibitor-search-wrapper">
              <Search size={18} className="exhibitor-search-icon" />
              <input type="text" className="exhibitor-search-input" placeholder="Search exhibitors by name..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} style={{ '--event-color': eventColor }} />
              {searchQuery && <div className="search-result-count">{filteredExhibitors.length} of {exhibitors.length} exhibitors</div>}
            </div>
          )}

          <div className="exhibitors-section" style={(event?.sponsorTiers || DEFAULT_TIERS).reduce((acc, tier) => { acc[`--tier-${tier.id}-color`] = tier.color; return acc; }, {})}>
            {exhibitorsLoading ? (
              <div className="loading-spinner-container">
                <div className="loading-spinner" style={{ borderTopColor: eventColor }} />
                <p style={{ fontSize: '0.9rem', color: '#666' }}>Loading Exhibitors...</p>
              </div>
            ) : groupedExhibitors.length > 0 ? (
              groupedExhibitors.map((group, gIdx) => (
                <div key={gIdx} className="exhibitors-group">
                  <h3 className="group-header">{getGroupTitle(group.type, group.list.length)}<span className="group-count">({group.list.length})</span></h3>
                  <div className="exhibitors-grid">
                    {group.list.map(ex => (
                      <div key={ex.id} className="exhibitor-card"
                        style={{ '--event-color': eventColor, '--tier-color': group.color, '--tier-text-color': getContrastColor(group.color) }}
                        onClick={() => {
                          if (isAdmin && window.confirm("Edit this exhibitor? (Cancel to just view)")) {
                            setSelectedExhibitor(ex); setShowExhibitorAdminModal(true);
                          } else { setSelectedExhibitor(ex); setShowExhibitorDetailModal(true); }
                        }}>
                        <div className="exhibitor-logo-container"><img src={ex.logo} alt={ex.name} className="exhibitor-logo" /></div>
                        <div className="exhibitor-name-tag">{ex.name}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <p className="no-comments" style={{ textAlign: 'center', padding: '20px' }}>
                {searchQuery ? 'No exhibitors match your search.' : 'Exhibitors list will be updated soon.'}
              </p>
            )}
          </div>
        </div>

        {/* ── SCHEDULE SECTION ── */}
        <div className="hub-section scroll-reveal" ref={scheduleRef} id="section-schedule">
          <h2 className="hub-section-title"><CalendarClock size={20} className="title-icon" /> Event Schedule</h2>
          
          {isAdmin && (
            <div className="admin-manage-exhibitors" style={{ marginBottom: '20px' }}>
              <div className="admin-manage-title"><Calendar size={18} /><span>Admin: Manage Schedule</span></div>
              <div className="admin-action-btns">
                <button className="btn-admin-add" onClick={() => setShowScheduleModal(true)} style={{ background: '#f0fdf4', color: '#16a34a', border: '1px solid #bbf7d0' }}>
                  <Settings size={14} /><span>Manage</span>
                </button>
              </div>
            </div>
          )}

          {schedule.length > 0 ? (
            <div className="schedule-multi-day-container">
              {/* Day Tabs */}
              {schedule.length > 1 && (
                <div className="schedule-day-tabs" style={{ marginBottom: '24px' }}>
                  {schedule.map((day, idx) => (
                    <button 
                      key={idx} 
                      className={`day-tab-btn ${activeScheduleDay === idx ? 'active' : ''}`}
                      style={{
                        padding: '6px 16px',
                        fontSize: '0.8rem',
                        height: 'auto',
                        '--active-color': eventColor
                      }}
                      onClick={() => setActiveScheduleDay(idx)}
                    >
                      Day {idx + 1}
                    </button>
                  ))}
                </div>
              )}

              {/* Vertical Tracks with Tabulated Items */}
              <div className="tracks-vertical-container" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                {Object.keys(scheduleData.tracks)
                  .sort((a, b) => {
                    // Always put Exhibition first, then sort others alphabetically
                    if (a.toLowerCase() === 'exhibition') return -1;
                    if (b.toLowerCase() === 'exhibition') return 1;
                    return a.localeCompare(b);
                  })
                  .map((trackName) => {
                    const trackData = scheduleData.tracks[trackName];
                    const day = trackData.days[activeScheduleDay];
                    const trackColor = trackData.color || eventColor;
                    if (!day || !day.items || day.items.length === 0) return null;

                  return (
                    <div key={trackName} className="schedule-track-group">
                      {/* Slim Track Label */}
                      <div className="track-label-slim" style={{ 
                        fontSize: '0.75rem', 
                        fontWeight: 800, 
                        color: trackColor, 
                        textTransform: 'uppercase', 
                        letterSpacing: '1px',
                        marginBottom: '8px',
                        paddingLeft: '4px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                      }}>
                        {trackName}
                        <div style={{ flex: 1, height: '1px', background: `${trackColor}20` }} />
                      </div>

                      {/* Tabulated Sessions */}
                      <div className="tabulated-sessions" style={{ background: '#fff', borderRadius: '12px', border: '1px solid #f1f5f9', overflow: 'hidden', boxShadow: '0 4px 20px rgba(0,0,0,0.03)' }}>
                        {day.items.map((item, i) => (
                          <div key={i} className="session-table-row" style={{ 
                            display: 'flex', 
                            borderBottom: i === day.items.length - 1 ? 'none' : '1px solid #f1f5f9',
                            padding: 0,
                            gap: 0,
                            alignItems: 'stretch',
                            transition: 'background 0.2s ease'
                          }}>
                            {/* Time Column (Wider for ranges) */}
                            <div className="session-time-col" style={{ 
                              minWidth: '160px', 
                              width: '160px',
                              fontSize: '0.85rem', 
                              fontWeight: 900, 
                              color: trackColor,
                              padding: '24px 16px',
                              background: `${trackColor}05`,
                              borderRight: `2px solid ${trackColor}10`,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              textAlign: 'center',
                              letterSpacing: '-0.5px'
                            }}>
                              {item.time}
                            </div>
                            
                            {/* Content Column */}
                            <div className="session-content-col" style={{ flex: 1, padding: '20px 24px' }}>
                              <div className="session-hierarchy-container">
                                {/* Primary: Topic or Title */}
                                <div className="session-primary-title" style={{ 
                                  fontSize: '1.1rem', 
                                  fontWeight: 800, 
                                  color: '#1e293b', 
                                  marginBottom: '8px',
                                  lineHeight: '1.4'
                                }}>
                                  {item.topic || item.title}
                                </div>

                                {/* Secondary: Meta Info (Speaker & Uni) */}
                                {(item.speaker || item.university) && (
                                  <div className="session-meta-row" style={{ 
                                    display: 'flex', 
                                    flexWrap: 'wrap', 
                                    gap: '16px', 
                                    marginBottom: (item.description || (item.topic && item.title)) ? '12px' : '0',
                                    alignItems: 'center'
                                  }}>
                                    {item.speaker && (
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: '#475569', fontWeight: 600 }}>
                                        <div style={{ width: '24px', height: '24px', borderRadius: '50%', background: `${trackColor}15`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: trackColor }}>
                                          <User size={14} />
                                        </div>
                                        {item.speaker}
                                      </div>
                                    )}
                                    {item.university && (
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: '#64748b' }}>
                                        <GraduationCap size={16} style={{ color: '#94a3b8' }} />
                                        {item.university}
                                      </div>
                                    )}
                                  </div>
                                )}

                                {/* Tertiary: Description or Additional Title */}
                                {(item.description || (item.topic && item.title)) && (
                                  <div style={{ 
                                    fontSize: '0.9rem', 
                                    color: '#64748b', 
                                    lineHeight: '1.6',
                                    padding: '10px 14px',
                                    background: '#f8fafc',
                                    borderRadius: '8px',
                                    borderLeft: `3px solid ${trackColor}40`
                                  }}>
                                    {item.topic && item.title && item.title !== item.topic && (
                                      <div style={{ fontWeight: 700, color: '#334155', marginBottom: '4px' }}>{item.title}</div>
                                    )}
                                    {item.description}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="schedule-empty-state">
              <div className="schedule-empty-icon"><CalendarClock size={32} /></div>
              <div className="schedule-empty-title">Schedule Coming Soon</div>
              <p className="schedule-empty-text">The event schedule will be announced shortly. Stay tuned for exciting sessions and workshops!</p>
            </div>
          )}
        </div>

        {/* ── SPEAKERS SECTION ── */}
        <div className="hub-section scroll-reveal" ref={speakersRef} id="section-speakers">
          <h2 className="hub-section-title"><Mic size={20} className="title-icon" /> Speakers & Keynotes</h2>
          
          {isAdmin && (
            <div className="admin-manage-exhibitors" style={{ marginBottom: '20px' }}>
              <div className="admin-manage-title"><Mic size={18} /><span>Admin: Manage Speakers</span></div>
              <div className="admin-action-btns">
                <button className="btn-admin-add" onClick={() => setShowSpeakerModal(true)} style={{ background: '#f5f3ff', color: '#8B5CF6', border: '1px solid #ddd6fe' }}>
                  <Settings size={14} /><span>Manage</span>
                </button>
              </div>
            </div>
          )}

          {event?.speakers?.length > 0 ? (
            <div className="speakers-grid">
              {event.speakers.map((speaker, i) => (
                <div key={i} className="speaker-card" onClick={() => setExpandedSpeaker(expandedSpeaker === i ? null : i)}>
                  <div className="speaker-photo">
                    {speaker.photo ? (
                      <img src={speaker.photo} alt={speaker.name} />
                    ) : (
                      <div className="speaker-photo-fallback" style={{ background: `${eventColor}20`, color: eventColor }}>
                        <User size={32} />
                      </div>
                    )}
                  </div>
                  <div className="speaker-info">
                    <div className="speaker-name">{speaker.name}</div>
                    {speaker.title && <div className="speaker-role">{speaker.title}</div>}
                    {speaker.organization && <div className="speaker-org">{speaker.organization}</div>}
                  </div>
                  {expandedSpeaker === i && speaker.bio && (
                    <div className="speaker-bio-expanded">{speaker.bio}</div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="schedule-empty-state">
              <div className="schedule-empty-icon"><Mic size={32} /></div>
              <div className="schedule-empty-title">Speakers Coming Soon</div>
              <p className="schedule-empty-text">Our lineup of distinguished speakers will be announced shortly.</p>
            </div>
          )}
        </div>

        {/* ── GALLERY SECTION ── */}
        <div className="hub-section scroll-reveal" ref={galleryRef} id="section-gallery">
          <h2 className="hub-section-title"><Image size={20} className="title-icon" /> Event Gallery</h2>
          
          {isAdmin && (
            <div className="admin-manage-exhibitors" style={{ marginBottom: '20px' }}>
              <div className="admin-manage-title"><Image size={18} /><span>Admin: Manage Gallery</span></div>
              <div className="admin-action-btns">
                <button className="btn-admin-add" onClick={() => setShowGalleryModal(true)} style={{ background: '#eff6ff', color: '#3B82F6', border: '1px solid #bfdbfe' }}>
                  <Settings size={14} /><span>Manage</span>
                </button>
              </div>
            </div>
          )}

          {event?.gallery?.length > 0 ? (
            <div className="gallery-carousel-wrapper">
              <div className="gallery-carousel">
                <div className="gallery-slide">
                  {event.gallery[galleryIndex]?.type === 'video' ? (
                    <div className="gallery-video-container">
                      <iframe
                        src={event.gallery[galleryIndex].url.replace('watch?v=', 'embed/')}
                        title={event.gallery[galleryIndex].caption || 'Event Video'}
                        allowFullScreen
                        style={{ width: '100%', height: '100%', border: 0, borderRadius: '16px' }}
                      />
                    </div>
                  ) : (
                    <img
                      src={event.gallery[galleryIndex]?.url}
                      alt={event.gallery[galleryIndex]?.caption || 'Event Photo'}
                      onClick={() => setLightboxImage(event.gallery[galleryIndex]?.url)}
                      className="gallery-slide-img"
                    />
                  )}
                </div>

                {event.gallery.length > 1 && (
                  <>
                    <button className="gallery-nav-btn prev" onClick={() => setGalleryIndex(i => i === 0 ? event.gallery.length - 1 : i - 1)}>
                      <ChevronLeft size={24} />
                    </button>
                    <button className="gallery-nav-btn next" onClick={() => setGalleryIndex(i => i === event.gallery.length - 1 ? 0 : i + 1)}>
                      <ChevronRight size={24} />
                    </button>
                  </>
                )}
              </div>

              {event.gallery[galleryIndex]?.caption && (
                <div className="gallery-caption">{event.gallery[galleryIndex].caption}</div>
              )}

              {event.gallery.length > 1 && (
                <div className="gallery-dots">
                  {event.gallery.map((_, i) => (
                    <button
                      key={i}
                      className={`gallery-dot ${i === galleryIndex ? 'active' : ''}`}
                      style={i === galleryIndex ? { background: eventColor } : {}}
                      onClick={() => setGalleryIndex(i)}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="schedule-empty-state">
              <div className="schedule-empty-icon"><Image size={32} /></div>
              <div className="schedule-empty-title">Gallery Coming Soon</div>
              <p className="schedule-empty-text">Event photos and videos will be shared here. Stay tuned!</p>
            </div>
          )}
        </div>

        {/* Lightbox */}
        {lightboxImage && (
          <div className="gallery-lightbox" onClick={() => setLightboxImage(null)}>
            <img src={lightboxImage} alt="Full size" />
            <button className="lightbox-close"><X size={24} /></button>
          </div>
        )}

        {/* ── COMMENTS SECTION ── */}
        <div className="hub-section scroll-reveal" ref={commentsRef} id="section-comments" style={{ paddingBottom: '100px' }}>
          <h2 className="hub-section-title"><MessageCircle size={20} className="title-icon" /> Comments ({comments.length})</h2>
          <form className="comment-form" onSubmit={handleComment}>
            {!user && <input type="text" placeholder="Your Name" className="guest-name-input" value={guestName} onChange={e => setGuestName(e.target.value)} required />}
            <div className="comment-input-row">
              <input type="text" placeholder="Add a comment..." value={newComment} onChange={e => setNewComment(e.target.value)} disabled={isSubmittingComment} />
              <button type="submit" disabled={!newComment.trim() || isSubmittingComment}><Send size={18} /></button>
            </div>
          </form>
          <div className="comments-list">
            {comments.length > 0 ? comments.map(comment => (
              <div key={comment.id} className="comment-item">
                <div className="comment-avatar">
                  {comment.userPhoto ? <img src={comment.userPhoto} alt={comment.userName} /> : <div className="avatar-placeholder">{comment.userName?.charAt(0)}</div>}
                </div>
                <div className="comment-body">
                  <div className="comment-user-row">
                    <span className="comment-username">{comment.userName}</span>
                    <div className="comment-meta-actions">
                      <span className="comment-date">{new Date(comment.createdAt).toLocaleDateString()}</span>
                      {(user?.uid === comment.userId || guestId === comment.userId || user?.email === 'admin@midpoint.ae') && (
                        <button className="comment-delete-btn" onClick={() => handleDeleteComment(comment.id)} aria-label="Delete comment"><Trash size={14} /></button>
                      )}
                    </div>
                  </div>
                  <p className="comment-text">{comment.text}</p>
                </div>
              </div>
            )) : <p className="no-comments">No comments yet. Be the first to join the conversation!</p>}
          </div>
        </div>
      </div>

      {/* ═══ STICKY BOTTOM CTA ═══ */}
      <div className="hub-sticky-cta">
        <div className="cta-social-btns">
          <button className={`cta-icon-btn ${liked ? 'liked' : ''}`} onClick={handleLike} style={liked ? { background: eventColor, borderColor: eventColor } : {}}>
            <Heart size={20} fill={liked ? 'white' : 'transparent'} />
          </button>
          <button className="cta-icon-btn" onClick={handleShare}><Share2 size={20} /></button>
        </div>
        <button className="cta-register-btn" style={{ background: eventColor }} onClick={() => setShowRegisterModal(true)}>
          <User size={16} /> Register for Free
        </button>
      </div>

      {/* Share Toast */}
      <div className={`share-toast ${showShareToast ? 'visible' : ''}`}><Check size={16} /> Link copied to clipboard!</div>

      {/* ═══ MODALS ═══ */}
      <RegisterModal isOpen={showRegisterModal} onClose={() => setShowRegisterModal(false)} event={event} />
      <EnquiryModal isOpen={showEnquiryModal} onClose={() => setShowEnquiryModal(false)} event={event} />
      <ExhibitorAdminModal
        isOpen={showExhibitorAdminModal}
        onClose={() => setShowExhibitorAdminModal(false)}
        eventId={event?.id}
        exhibitor={selectedExhibitor}
        exhibitors={exhibitors}
        onSaved={() => { fetchExhibitors(); checkFloorPlan(); }}
        sponsorTiers={event?.sponsorTiers || DEFAULT_TIERS}
      />
      <ExhibitorDetailModal isOpen={showExhibitorDetailModal} onClose={() => setShowExhibitorDetailModal(false)} exhibitor={selectedExhibitor} eventColor={eventColor} />
      <TierSettingsModal isOpen={showTierSettingsModal} onClose={() => setShowTierSettingsModal(false)} event={event} onSaved={loadEventData} />
      <FloorPlanBuilder isOpen={showFloorPlanBuilder} onClose={() => setShowFloorPlanBuilder(false)} eventId={event?.id} exhibitors={exhibitors} sponsorTiers={event?.sponsorTiers || DEFAULT_TIERS} onSaved={checkFloorPlan} />
      <FloorPlanViewer
        isOpen={showFloorPlanViewer}
        onClose={() => setShowFloorPlanViewer(false)}
        eventId={event?.id}
        sponsorTiers={event?.sponsorTiers || DEFAULT_TIERS}
        event={event}
        exhibitors={exhibitors}
        isAdmin={isAdmin}
      />
      <GalleryAdminModal isOpen={showGalleryModal} onClose={() => setShowGalleryModal(false)} event={event} onSaved={() => loadEventData(false)} />
      <SpeakerAdminModal isOpen={showSpeakerModal} onClose={() => setShowSpeakerModal(false)} event={event} onSaved={() => loadEventData(false)} />
      <ScheduleAdminModal 
        isOpen={showScheduleModal} 
        onClose={() => setShowScheduleModal(false)} 
        event={event} 
        onSaved={() => loadEventData(false)} 
        startDate={startDate}
        endDate={endDate}
        eventColor={eventColor}
      />
    </div>
  );
}
