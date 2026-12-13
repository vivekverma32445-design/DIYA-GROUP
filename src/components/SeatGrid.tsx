import React, { useMemo, useState } from 'react';
import { Lock, Search } from 'lucide-react';
import type { Gender, SeatView } from '../types';

interface SeatGridProps {
  seats: SeatView[];
  selectedSeat?: number | null;
  onSelectSeat?: (seat: SeatView) => void;
  restrictToGender?: Gender | null;
  isAdmin?: boolean;
}

export const SeatGrid: React.FC<SeatGridProps> = ({
  seats,
  selectedSeat,
  onSelectSeat,
  restrictToGender,
  isAdmin = false,
}) => {
  const [sectionFilter, setSectionFilter] = useState<'ALL' | 'BOYS' | 'GIRLS'>(
    restrictToGender === 'Male' ? 'BOYS' : restrictToGender === 'Female' ? 'GIRLS' : 'ALL'
  );
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'BOOKED' | 'LOCKED'>('ALL');
  const [search, setSearch] = useState('');

  const counts = useMemo(() => {
    let open = 0;
    let booked = 0;
    let locked = 0;
    for (const s of seats) {
      if (s.status === 'OPEN') open++;
      else if (s.status === 'BOOKED') booked++;
      else locked++;
    }
    return { total: seats.length, open, booked, locked };
  }, [seats]);

  const filterSeat = (s: SeatView) => {
    if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const seatStr = String(s.seatNumber).padStart(2, '0');
      const matchNum = seatStr.includes(q) || String(s.seatNumber) === q;
      const matchName = isAdmin && s.occupantName?.toLowerCase().includes(q);
      if (!matchNum && !matchName) return false;
    }
    return true;
  };

  const boysSeats = useMemo(
    () => seats.filter((s) => s.seatNumber <= 40).filter(filterSeat),
    [seats, statusFilter, search, isAdmin]
  );
  const girlsSeats = useMemo(
    () => seats.filter((s) => s.seatNumber > 40).filter(filterSeat),
    [seats, statusFilter, search, isAdmin]
  );

  const renderSeatButton = (seat: SeatView) => {
    const isSelected = selectedSeat === seat.seatNumber;
    const genderBlocked =
      (restrictToGender === 'Male' && seat.seatNumber > 40) ||
      (restrictToGender === 'Female' && seat.seatNumber <= 40);

    const canClick =
      Boolean(onSelectSeat) &&
      (isAdmin || (seat.status === 'OPEN' && !genderBlocked));

    let cardClasses =
      'bg-[#F1FBF4] dark:bg-emerald-950/30 border-[#86EFAC] dark:border-emerald-800 text-[#0B4F28] dark:text-emerald-300 hover:bg-[#DCFCE7] dark:hover:bg-emerald-900/40';
    let subLabel = 'OPEN';

    if (isSelected) {
      cardClasses =
        'bg-[#0B4F28] border-[#0B4F28] text-white shadow-md ring-2 ring-[#0B4F28]/35 scale-[1.04] z-10';
      subLabel = 'SELECTED';
    } else if (seat.status === 'BOOKED') {
      cardClasses = isAdmin
        ? 'bg-[#DC2626] border-[#DC2626] text-white hover:bg-[#B91C1C]'
        : 'bg-[#FEF2F2] dark:bg-red-950/40 border-[#FCA5A5] dark:border-red-900 text-[#B91C1C] dark:text-red-300 opacity-90';
      subLabel = isAdmin && seat.occupantName ? seat.occupantName.split(' ')[0] : 'BOOKED';
    } else if (seat.status === 'LOCKED' || genderBlocked) {
      cardClasses =
        'bg-slate-100 dark:bg-slate-800/70 border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400';
      subLabel = genderBlocked ? 'RESTRICTED' : 'LOCKED';
    }

    return (
      <button
        key={seat.seatNumber}
        type="button"
        disabled={!canClick}
        onClick={() => canClick && onSelectSeat?.(seat)}
        className={`relative flex flex-col items-center justify-center rounded-xl border p-2 min-h-[64px] transition-all duration-150 ${cardClasses} ${
          canClick ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.95]' : 'cursor-not-allowed'
        }`}
        title={
          genderBlocked
            ? `Reserved for ${seat.section} Section`
            : seat.status === 'BOOKED'
            ? seat.occupantName
              ? `Seat ${seat.seatNumber} — ${seat.occupantName}`
              : `Seat ${seat.seatNumber} — Occupied`
            : seat.status === 'LOCKED'
            ? seat.lockReason || 'Locked for maintenance'
            : `Seat ${String(seat.seatNumber).padStart(2, '0')} — Available`
        }
      >
        <span className="font-mono-num text-base font-bold leading-none">
          {String(seat.seatNumber).padStart(2, '0')}
        </span>
        <span className="mt-1.5 text-[10px] font-semibold tracking-wide truncate max-w-full px-1 flex items-center gap-0.5">
          {seat.status === 'LOCKED' && <Lock className="w-2.5 h-2.5 shrink-0" />}
          {subLabel}
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-4">
      {/* Summary Strip */}
      <div className="grid grid-cols-4 gap-2 sm:gap-3">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 text-center">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total</p>
          <p className="font-mono-num text-lg font-bold text-slate-900 dark:text-white mt-0.5">
            {counts.total}
          </p>
        </div>
        <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-3 text-center">
          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">Available</p>
          <p className="font-mono-num text-lg font-bold text-emerald-800 dark:text-emerald-300 mt-0.5">
            {counts.open}
          </p>
        </div>
        <div className="rounded-xl bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900 p-3 text-center">
          <p className="text-[11px] font-medium text-red-700 dark:text-red-400">Booked</p>
          <p className="font-mono-num text-lg font-bold text-red-700 dark:text-red-300 mt-0.5">
            {counts.booked}
          </p>
        </div>
        <div className="rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3 text-center">
          <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Locked</p>
          <p className="font-mono-num text-lg font-bold text-slate-700 dark:text-slate-200 mt-0.5">
            {counts.locked}
          </p>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isAdmin ? 'Search seat # or student name...' : 'Search seat number (e.g. 05)...'}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B4F28]"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(['ALL', 'BOYS', 'GIRLS'] as const).map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setSectionFilter(sec)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                sectionFilter === sec
                  ? 'bg-[#0B4F28] text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {sec === 'ALL'
                ? 'All (01–80)'
                : sec === 'BOYS'
                ? 'Boys Section: 01–40'
                : 'Girls Section: 41–80'}
            </button>
          ))}
        </div>
      </div>

      {/* Status Filter + Color Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(['ALL', 'OPEN', 'BOOKED', 'LOCKED'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                statusFilter === st
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              {st === 'ALL'
                ? `All (${counts.total})`
                : st === 'OPEN'
                ? `Available (${counts.open})`
                : st === 'BOOKED'
                ? `Booked (${counts.booked})`
                : `Locked (${counts.locked})`}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4 text-xs font-medium text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
            Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
            Booked
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
            Locked
          </span>
        </div>
      </div>

      {/* Boys Section */}
      {(sectionFilter === 'ALL' || sectionFilter === 'BOYS') && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Boys Section (Seats 01–40)
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Dedicated male study wing · {seats.filter((s) => s.seatNumber <= 40 && s.status === 'OPEN').length} open
              </p>
            </div>
            {restrictToGender === 'Female' && (
              <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                Boys Only
              </span>
            )}
          </div>
          {boysSeats.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">No matching seats in Boys Section.</p>
          ) : (
            <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-8 gap-2">
              {boysSeats.map(renderSeatButton)}
            </div>
          )}
        </div>
      )}

      {/* Girls Section */}
      {(sectionFilter === 'ALL' || sectionFilter === 'GIRLS') && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Girls Section (Seats 41–80)
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Dedicated female study wing · {seats.filter((s) => s.seatNumber > 40 && s.status === 'OPEN').length} open
              </p>
            </div>
            {restrictToGender === 'Male' && (
              <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                Girls Only
              </span>
            )}
          </div>
          {girlsSeats.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">No matching seats in Girls Section.</p>
          ) : (
            <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-8 gap-2">
              {girlsSeats.map(renderSeatButton)}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
