import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HiOutlineCalendar, HiOutlineUsers, HiOutlineClock, HiOutlineLocationMarker, HiOutlineBell, HiOutlineStar, HiOutlineArrowRight, HiOutlineSearch, HiOutlineSparkles, HiOutlineCheckCircle } from 'react-icons/hi';
import { useAuth } from '../../context/AuthContext';
import { appointmentAPI, customerAPI } from '../../services/api';
import VerifiedBadge from '../../components/ui/VerifiedBadge';
import SmartArrivalWidget from '../../components/dashboard/SmartArrivalWidget';
import { CrowdLevelBadge, SourceNote } from '../../components/crowd/CrowdTiming';

const ACCENT = '#6D5EF7';

function JourneyBar({ currentStep }) {
  const steps = [
    { id: 'discover', label: 'Discover' },
    { id: 'book', label: 'Book' },
    { id: 'checkin', label: 'Check In' },
    { id: 'queue', label: 'Queue' },
    { id: 'complete', label: 'Done' },
  ];
  const idx = steps.findIndex((s) => s.id === currentStep);
  return (
    <div className="flex items-center gap-0 bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-100 dark:border-zinc-800 p-3 overflow-x-auto">
      {steps.map((step, i) => (
        <div key={step.id} className="flex items-center flex-shrink-0">
          <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold transition-all ${
            i <= idx
              ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
              : 'text-zinc-400 dark:text-zinc-600'
          }`}>
            <div className={`w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-bold ${
              i < idx
                ? 'bg-indigo-600 text-white'
                : i === idx
                  ? 'bg-indigo-600 text-white ring-2 ring-indigo-200 dark:ring-indigo-800'
                  : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-500 dark:text-zinc-400'
            }`}>
              {i < idx ? '✓' : i + 1}
            </div>
            {step.label}
          </div>
          {i < steps.length - 1 && (
            <div className={`w-4 h-0.5 mx-0.5 flex-shrink-0 ${i < idx ? 'bg-indigo-300 dark:bg-indigo-600' : 'bg-zinc-200 dark:bg-zinc-700'}`} />
          )}
        </div>
      ))}
    </div>
  );
}

const DashboardPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [bestTimesByBiz, setBestTimesByBiz] = useState({});
  const [checkingIn, setCheckingIn] = useState(false);

  useEffect(() => {
    fetchDashboard();
  }, []);

  const fetchDashboard = async () => {
    try {
      const response = await customerAPI.getDashboard();
      setDashboard(response.data);
    } catch (error) {
      console.error('Failed to fetch dashboard:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!dashboard?.nearbyBusinesses?.length) return;
    const targets = dashboard.nearbyBusinesses.slice(0, 2);
    let cancelled = false;
    Promise.all(
      targets.map((b) =>
        customerAPI.getBestTimes(b._id)
          .then((res) => ({ id: b._id, data: res.data }))
          .catch(() => null)
      )
    ).then((results) => {
      if (cancelled) return;
      const map = {};
      results.filter(Boolean).forEach((r) => { if (r.data?.best?.length) map[r.id] = r.data; });
      setBestTimesByBiz(map);
    });
    return () => { cancelled = true; };
  }, [dashboard]);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 18) return 'Good Afternoon';
    return 'Good Evening';
  };

  const handleServiceSearch = (e) => {
    e.preventDefault();
    const value = searchQuery.trim();
    if (!value) return;
    navigate(`/customer/explore?service=${encodeURIComponent(value)}`);
  };

  const appt = dashboard?.upcomingAppointment;

  const getJourneyStep = () => {
    if (!appt) return 'discover';
    const status = appt.status;
    if (status === 'completed') return 'complete';
    if (['checked_in', 'called'].includes(status)) return 'queue';
    if (status === 'check_in_requested') return 'queue';
    if (appt.queueEntryId) return 'queue';
    return 'book';
  };

  const handleCheckIn = async () => {
    const appt = dashboard?.upcomingAppointment;
    if (!appt) return;
    setCheckingIn(true);
    try {
      await appointmentAPI.checkIn(appt._id);
      await fetchDashboard();
    } catch (error) {
      alert(error.response?.data?.message || 'Could not check in right now.');
    } finally {
      setCheckingIn(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
            {getGreeting()}, {user?.name?.split(' ')[0]}!
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Here's what's happening today
          </p>
        </div>
        <form onSubmit={handleServiceSearch} className="relative">
          <HiOutlineSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
          <input
            type="text"
            placeholder="Search services..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 pr-4 py-2 text-sm bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary w-64"
          />
        </form>
      </div>

      <JourneyBar currentStep={getJourneyStep()} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {dashboard?.upcomingAppointment && (
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-100 dark:border-zinc-800 p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Upcoming Appointment</h2>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                  dashboard.upcomingAppointment.status === 'check_in_requested'
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400'
                    : 'bg-primary/10 text-primary'
                }`}>
                  {dashboard.upcomingAppointment.status === 'check_in_requested' ? 'Approval Pending' : 'Today'}
                </span>
              </div>
              {dashboard.upcomingAppointment.status === 'check_in_requested' && (
                <div className="mb-4 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-100 dark:border-amber-500/20 p-3 flex items-center gap-2">
                  <HiOutlineClock className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <p className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                    Waiting for business approval — they'll confirm your check-in shortly.
                  </p>
                </div>
              )}
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 flex items-center gap-1">
                    {dashboard.upcomingAppointment.business?.name}
                    <VerifiedBadge />
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    {dashboard.upcomingAppointment.service} • Token {dashboard.upcomingAppointment.tokenNumber}
                  </p>
                  {dashboard.upcomingAppointment.amount > 0 && (
                    <div className="flex items-center gap-2 mt-1.5">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        dashboard.upcomingAppointment.paidAt
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400'
                      }`}>
                        {dashboard.upcomingAppointment.paidAt ? 'Advance paid' : 'Advance pending'} · ₹{dashboard.upcomingAppointment.amount}
                      </span>
                      {!dashboard.upcomingAppointment.paidAt && (
                        <Link
                          to={`/customer/appointments/${dashboard.upcomingAppointment._id}/pay`}
                          className="text-[11px] font-semibold text-primary hover:text-primary/80"
                        >
                          Pay now →
                        </Link>
                      )}
                    </div>
                  )}
                  <div className="flex items-center gap-4 mt-2">
                    <span className="flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                      <HiOutlineClock className="w-3 h-3" />
                      {dashboard.upcomingAppointment.timeSlot}
                    </span>
                    <span className="flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                      <HiOutlineLocationMarker className="w-3 h-3" />
                      {dashboard.upcomingAppointment.business?.address || ''}
                    </span>
                  </div>
                </div>
                {dashboard.upcomingAppointment.status === 'check_in_requested' ? (
                  <div className="text-sm font-medium text-amber-600 dark:text-amber-400">
                    Awaiting approval
                  </div>
                ) : dashboard.upcomingAppointment.queueEntryId ? (
                  <Link
                    to="/customer/queue"
                    className="text-sm text-primary hover:text-primary/80 font-medium"
                  >
                    View Queue
                  </Link>
                ) : (
                  <button
                    onClick={handleCheckIn}
                    disabled={checkingIn}
                    className="inline-flex items-center px-4 py-2 text-sm font-semibold text-white bg-primary hover:bg-primary/90 rounded-xl disabled:opacity-50 transition-colors"
                  >
                    {checkingIn ? 'Checking in…' : 'Check in now'}
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-4 gap-3">
            <Link
              to="/customer/explore"
              className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-100 dark:border-zinc-800 p-4 hover:border-primary/50 transition-colors"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center mb-3">
                <HiOutlineSearch className="w-5 h-5 text-primary" />
              </div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Discover</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">Find services</p>
            </Link>
            <Link
              to="/customer/explore"
              className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-100 dark:border-zinc-800 p-4 hover:border-primary/50 transition-colors"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center mb-3">
                <HiOutlineSparkles className="w-5 h-5 text-primary" />
              </div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Compare</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">Smart compare</p>
            </Link>
            <Link
              to="/customer/queue"
              className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-100 dark:border-zinc-800 p-4 hover:border-primary/50 transition-colors"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center mb-3">
                <HiOutlineUsers className="w-5 h-5 text-primary" />
              </div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">My Queue</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">Track position</p>
            </Link>
            <Link
              to="/customer/appointments"
              className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-100 dark:border-zinc-800 p-4 hover:border-primary/50 transition-colors"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center mb-3">
                <HiOutlineCalendar className="w-5 h-5 text-primary" />
              </div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Appointments</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">View all</p>
            </Link>
          </div>

          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Nearby Services</h2>
              <Link
                to="/customer/nearby"
                className="text-xs text-primary hover:text-primary/80 font-medium flex items-center gap-1"
              >
                View All <HiOutlineArrowRight className="w-3 h-3" />
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {dashboard?.nearbyBusinesses?.slice(0, 3).map((service) => (
                <div
                  key={service._id}
                  className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-100 dark:border-zinc-800 p-4"
                >
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                      <HiOutlineStar className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{service.name}</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">{service.category}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-3">
                    <div className="flex items-center gap-1">
                      <HiOutlineStar className="w-3 h-3 text-amber-400 fill-amber-400" />
                      <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">{service.rating}</span>
                    </div>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">{service.address}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <SmartArrivalWidget />

          {Object.keys(bestTimesByBiz).length > 0 && (
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-100 dark:border-zinc-800 p-5">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 flex items-center justify-center">
                  <HiOutlineSparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Best Time to Visit</h2>
                  <p className="text-[11px] text-zinc-400 dark:text-zinc-500">QueueBook Smart Timing</p>
                </div>
              </div>
              <div className="space-y-3">
                {Object.entries(bestTimesByBiz).map(([bizId, data]) => {
                  const biz = (dashboard?.nearbyBusinesses || []).find((b) => b._id === bizId);
                  const pick = data.best[0];
                  if (!pick) return null;
                  return (
                    <Link key={bizId} to={`/b/${bizId}`}
                      className="block rounded-xl bg-zinc-50 dark:bg-zinc-800/60 p-3 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">{biz?.name || 'Business'}</p>
                      <div className="flex items-center justify-between mt-2">
                        <div>
                          <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">{pick.time}</p>
                          <p className="text-[10px] text-zinc-400 dark:text-zinc-500 capitalize">{pick.dateLabel}</p>
                        </div>
                        <CrowdLevelBadge level={pick.crowdLevel} />
                      </div>
                    </Link>
                  );
                })}
              </div>
              <div className="mt-3">
                <SourceNote source={Object.values(bestTimesByBiz)[0]?.source} />
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Notifications</h2>
              <Link
                to="/customer/notifications"
                className="text-xs text-primary hover:text-primary/80 font-medium"
              >
                View All
              </Link>
            </div>
            <div className="space-y-3">
              {dashboard?.unreadNotifications?.slice(0, 3).map((notification) => (
                <div
                  key={notification._id}
                  className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-100 dark:border-zinc-800 p-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <HiOutlineBell className="w-4 h-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {notification.title}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-2">
                        {notification.message}
                      </p>
                      <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-1">
                        {new Date(notification.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export default DashboardPage;
