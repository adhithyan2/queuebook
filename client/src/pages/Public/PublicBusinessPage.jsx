import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  HiOutlineStar, HiOutlineMapPin, HiOutlinePhone, HiOutlineClock,
  HiOutlineUsers, HiOutlineArrowRight, HiCheckBadge, HiOutlineHashtag,
  HiOutlineSparkles, HiOutlineFire, HiOutlineGlobeAlt,
  HiOutlineCheckCircle, HiOutlineXMark, HiOutlineUserCircle,
} from 'react-icons/hi2';
import { customerAPI } from '../../services/api';
import { HourlyCrowdBars, CrowdLevelBadge, CrowdLegend, SourceNote } from '../../components/crowd/CrowdTiming';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function formatTime(hhmm) {
  if (!hhmm) return '—';
  const [h, m] = String(hhmm).split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, '0')} ${period}`;
}

function SectionHeader({ icon: Icon, title, subtitle }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 flex items-center justify-center flex-shrink-0">
        <Icon className="w-4.5 h-4.5 text-indigo-600 dark:text-indigo-400" />
      </div>
      <div>
        <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">{title}</h2>
        {subtitle && <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5">{subtitle}</p>}
      </div>
    </div>
  );
}

function Card({ children, className = '' }) {
  return (
    <div className={`bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-100 dark:border-zinc-800 p-5 ${className}`}>
      {children}
    </div>
  );
}

export default function PublicBusinessPage() {
  const { businessId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bestTimes, setBestTimes] = useState(null);
  const [crowd, setCrowd] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    customerAPI.getBusinessPublic(businessId)
      .then((res) => setData(res.data))
      .catch((e) => setError(e.response?.data?.message || 'Business not found'))
      .finally(() => setLoading(false));
    customerAPI.getBestTimes(businessId)
      .then((res) => setBestTimes(res.data))
      .catch(() => {});
    customerAPI.getCrowdAnalytics(businessId)
      .then((res) => setCrowd(res.data))
      .catch(() => {});
  }, [businessId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#09090b]">
        <div className="w-6 h-6 border-2 border-indigo-400/20 border-t-indigo-400 rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#09090b] p-4">
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-100 dark:border-zinc-800 p-8 max-w-sm w-full text-center">
          <HiOutlineHashtag className="w-10 h-10 text-red-500 mx-auto mb-3" />
          <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Business Not Found</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">{error}</p>
          <Link to="/" className="mt-5 inline-flex px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors">
            Go to QueueBook
          </Link>
        </div>
      </div>
    );
  }

  const { business, liveQueue, recentReviews } = data;
  const averageRating = recentReviews?.length
    ? (recentReviews.reduce((s, r) => s + r.rating, 0) / recentReviews.length).toFixed(1)
    : business.rating;

  const today = DAYS[new Date().getDay() === 0 ? 6 : new Date().getDay() - 1];
  const todayHours = business.openingHours?.find((h) => h.day === today);

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'services', label: 'Services' },
    { id: 'staff', label: 'Staff' },
    { id: 'timing', label: 'Timing' },
  ];

  return (
    <div className="min-h-screen bg-[#09090b]">
      <div className="bg-gradient-to-br from-indigo-600 to-violet-700">
        <div className="max-w-2xl mx-auto px-4 py-8">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center text-white text-lg font-extrabold flex-shrink-0">
              {business.name?.charAt(0)?.toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-xl font-bold text-white flex items-center gap-1.5">
                {business.name}
                <HiCheckBadge className="w-5 h-5 text-indigo-200" />
              </h1>
              <p className="text-sm text-indigo-100 capitalize">{business.category}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 mt-4">
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/15 text-white text-xs font-medium">
              <HiOutlineStar className="w-3.5 h-3.5 text-amber-300" /> {Number(averageRating) || '—'}
            </span>
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/15 text-white text-xs font-medium">
              <HiOutlineMapPin className="w-3.5 h-3.5" /> {business.address || 'No address'}
            </span>
            {business.phone && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/15 text-white text-xs font-medium">
                <HiOutlinePhone className="w-3.5 h-3.5" /> {business.phone}
              </span>
            )}
            {todayHours && !todayHours.closed && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/15 text-white text-xs font-medium">
                <HiOutlineClock className="w-3.5 h-3.5" /> Open {formatTime(todayHours.open)}–{formatTime(todayHours.close)}
              </span>
            )}
          </div>

          <div className="flex gap-1.5 mt-4 overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap transition-all ${
                  activeTab === tab.id
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'bg-white/10 text-white/80 hover:bg-white/20'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-6 space-y-5">

        {activeTab === 'overview' && (
          <>
            <Card>
              <SectionHeader icon={HiOutlineUsers} title="Live Queue" />
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 p-3 text-center">
                  <HiOutlineUsers className="w-4 h-4 text-amber-600 mx-auto mb-1" />
                  <p className="text-xl font-bold text-zinc-900 dark:text-zinc-100">{liveQueue.waiting}</p>
                  <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Waiting</p>
                </div>
                <div className="rounded-xl bg-indigo-50 dark:bg-indigo-500/10 p-3 text-center">
                  <HiOutlineHashtag className="w-4 h-4 text-indigo-600 mx-auto mb-1" />
                  <p className="text-xl font-bold text-zinc-900 dark:text-zinc-100">{liveQueue.currentToken != null ? `Q${liveQueue.currentToken}` : '—'}</p>
                  <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Now Serving</p>
                </div>
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 p-3 text-center">
                  <HiOutlineClock className="w-4 h-4 text-emerald-600 mx-auto mb-1" />
                  <p className="text-xl font-bold text-zinc-900 dark:text-zinc-100">{liveQueue.estimatedWait}m</p>
                  <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Est. Wait</p>
                </div>
              </div>
            </Card>

            {business.description && (
              <Card>
                <SectionHeader icon={HiOutlineGlobeAlt} title="About" subtitle={business.category} />
                <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">{business.description}</p>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  {business.phone && (
                    <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <HiOutlinePhone className="w-3.5 h-3.5 text-indigo-500" /> {business.phone}
                    </div>
                  )}
                  {business.email && (
                    <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <HiOutlineGlobeAlt className="w-3.5 h-3.5 text-indigo-500" /> {business.email}
                    </div>
                  )}
                </div>
              </Card>
            )}

            {business.openingHours?.length > 0 && (
              <Card>
                <SectionHeader icon={HiOutlineClock} title="Opening Hours" />
                <div className="space-y-1.5">
                  {DAYS.map((day, i) => {
                    const hours = business.openingHours.find((h) => h.day === day);
                    const isToday = day === today;
                    return (
                      <div key={day} className={`flex items-center justify-between py-1.5 px-3 rounded-lg ${isToday ? 'bg-indigo-50 dark:bg-indigo-500/10' : ''}`}>
                        <span className={`text-xs font-medium ${isToday ? 'text-indigo-600 dark:text-indigo-400 font-bold' : 'text-zinc-600 dark:text-zinc-400'}`}>
                          {DAY_LABELS[i]} {isToday && '(Today)'}
                        </span>
                        {hours?.closed ? (
                          <span className="text-xs font-medium text-red-400">Closed</span>
                        ) : (
                          <span className="text-xs text-zinc-700 dark:text-zinc-300 font-medium">
                            {formatTime(hours?.open)} – {formatTime(hours?.close)}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}

            {recentReviews?.length > 0 && (
              <Card>
                <SectionHeader icon={HiOutlineStar} title="Reviews" subtitle={`${recentReviews.length} recent`} />
                <div className="space-y-3">
                  {recentReviews.map((r) => (
                    <div key={r._id} className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0">
                        {r.user?.name?.charAt(0)?.toUpperCase() || 'U'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{r.user?.name || 'Anonymous'}</span>
                          <div className="flex gap-0.5">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <HiOutlineStar key={i} className={`w-3 h-3 ${i < r.rating ? 'text-amber-400 fill-amber-400' : 'text-zinc-200 dark:text-zinc-700'}`} />
                            ))}
                          </div>
                        </div>
                        {r.comment && <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">{r.comment}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </>
        )}

        {activeTab === 'services' && (
          <Card>
            <SectionHeader icon={HiOutlineCheckCircle} title="Services" subtitle={`${business.services?.length || 0} available`} />
            {business.services?.length > 0 ? (
              <div className="space-y-2">
                {business.services.map((s) => (
                  <div key={s.name} className="flex items-center justify-between py-3 border-b border-zinc-50 dark:border-zinc-800/50 last:border-0">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{s.name}</p>
                      {s.description && <p className="text-xs text-zinc-400 mt-0.5 truncate">{s.description}</p>}
                      {s.staff?.length > 0 && (
                        <p className="text-[10px] text-zinc-400 mt-1">
                          Available with: {s.staff.join(', ')}
                        </p>
                      )}
                    </div>
                    <div className="text-right flex-shrink-0 ml-3">
                      <span className="text-sm font-bold text-indigo-600 dark:text-indigo-400">{s.price ? `₹${s.price}` : 'Free'}</span>
                      <p className="text-[10px] text-zinc-400">{s.duration} min</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-zinc-400">No services listed</p>
            )}
          </Card>
        )}

        {activeTab === 'staff' && (
          <Card>
            <SectionHeader icon={HiOutlineUserCircle} title="Our Team" subtitle={`${business.staff?.length || 0} team members`} />
            {business.staff?.length > 0 ? (
              <div className="space-y-3">
                {business.staff.map((member, idx) => (
                  <div key={idx} className="flex items-start gap-3 py-3 border-b border-zinc-50 dark:border-zinc-800/50 last:border-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white text-sm font-bold flex-shrink-0">
                      {member.name?.charAt(0)?.toUpperCase() || 'S'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">{member.name || `Staff ${idx + 1}`}</p>
                      {member.role && <p className="text-xs text-zinc-400 capitalize">{member.role}</p>}
                      {member.services?.length > 0 && (
                        <p className="text-[10px] text-zinc-400 mt-1">
                          Specializes in: {member.services.join(', ')}
                        </p>
                      )}
                      {member.experience && (
                        <p className="text-[10px] text-zinc-400 mt-0.5">{member.experience} years experience</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-6">
                <HiOutlineUserCircle className="w-10 h-10 text-zinc-200 dark:text-zinc-700 mx-auto mb-2" />
                <p className="text-sm text-zinc-400">No team members listed yet</p>
              </div>
            )}
          </Card>
        )}

        {activeTab === 'timing' && (
          <>
            {business.openingHours?.length > 0 && (
              <Card>
                <SectionHeader icon={HiOutlineClock} title="Opening Hours" />
                <div className="space-y-1.5">
                  {DAYS.map((day, i) => {
                    const hours = business.openingHours.find((h) => h.day === day);
                    const isToday = day === today;
                    return (
                      <div key={day} className={`flex items-center justify-between py-1.5 px-3 rounded-lg ${isToday ? 'bg-indigo-50 dark:bg-indigo-500/10' : ''}`}>
                        <span className={`text-xs font-medium ${isToday ? 'text-indigo-600 dark:text-indigo-400 font-bold' : 'text-zinc-600 dark:text-zinc-400'}`}>
                          {DAY_LABELS[i]} {isToday && '(Today)'}
                        </span>
                        {hours?.closed ? (
                          <span className="text-xs font-medium text-red-400 flex items-center gap-1"><HiOutlineXMark className="w-3 h-3" /> Closed</span>
                        ) : (
                          <span className="text-xs text-zinc-700 dark:text-zinc-300 font-medium">
                            {formatTime(hours?.open)} – {formatTime(hours?.close)}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}

            {(bestTimes || crowd) && (
              <Card>
                <SectionHeader icon={HiOutlineSparkles} title="Smart Timing" subtitle="Busy hours & best time to visit" />
                {bestTimes?.best?.length > 0 && (
                  <div className="mb-4">
                    <h3 className="text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-2 flex items-center gap-1.5">
                      <HiOutlineSparkles className="w-3.5 h-3.5 text-amber-500" /> Best times to visit
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {bestTimes.best.map((b, i) => (
                        <div key={b.date + b.time} className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/20 p-3">
                          <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold capitalize">
                            {i === 0 ? 'Best pick' : i === 1 ? 'Runner-up' : 'Also quiet'} · {b.dateLabel}
                          </p>
                          <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100 mt-1">{b.time}</p>
                          <div className="mt-1.5"><CrowdLevelBadge level={b.crowdLevel} /></div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {crowd?.hourly?.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-2 flex items-center gap-1.5">
                      <HiOutlineFire className="w-3.5 h-3.5 text-orange-500" />
                      Crowd by hour
                      {crowd.peakHour && <span className="text-[10px] font-semibold text-orange-500 ml-auto">Peak ~{crowd.peakHour.label}</span>}
                    </h3>
                    <HourlyCrowdBars hourly={crowd.hourly} height="h-24" compact />
                    <div className="mt-3"><CrowdLegend /></div>
                  </div>
                )}

                <div className="mt-4"><SourceNote source={bestTimes?.source || crowd?.source} /></div>
              </Card>
            )}
          </>
        )}

        {business.facilities?.length > 0 && activeTab === 'overview' && (
          <Card>
            <SectionHeader icon={HiOutlineCheckCircle} title="Facilities" />
            <div className="flex flex-wrap gap-2">
              {business.facilities.map((f, i) => (
                <span key={i} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                  <HiOutlineCheckCircle className="w-3 h-3" /> {f}
                </span>
              ))}
            </div>
          </Card>
        )}

        {business.gallery?.length > 0 && activeTab === 'overview' && (
          <Card>
            <SectionHeader icon={HiOutlineGlobeAlt} title="Gallery" />
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {business.gallery.map((img, i) => (
                <div key={i} className="relative rounded-xl overflow-hidden aspect-square bg-zinc-100 dark:bg-zinc-800">
                  <img
                    src={img.url}
                    alt={img.caption || `${business.name} photo ${i + 1}`}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  {img.caption && (
                    <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent p-2">
                      <p className="text-[10px] text-white font-medium truncate">{img.caption}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>
        )}

        <div className="flex gap-3 sticky bottom-4">
          <button
            onClick={() => navigate(`/login?redirect=/customer/queue`)}
            className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-2xl border-2 border-indigo-500/30 text-indigo-400 text-sm font-semibold hover:bg-indigo-500/10 transition-colors bg-[#09090b]"
          >
            <HiOutlineUsers className="w-4 h-4" /> Join Queue
          </button>
          <button
            onClick={() => navigate(`/login?redirect=/customer/book/${businessId}`)}
            className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-sm font-semibold hover:opacity-90 transition-opacity"
          >
            Book Appointment <HiOutlineArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
