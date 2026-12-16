// Production Sync: Force Re-build 01-18-2026
"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState, useEffect, useRef, useMemo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  Play,
  Flame,
  Calendar,
  Target,
  X,
  BookOpen,
  Apple,
  Bot,
  Users,
  User,
  Pencil,
  Check,
  Flag,
  Crosshair,
  BarChart3,
  Smartphone,
  MessageSquare,
  Ruler,
  Timer,
  Camera,
  Loader2,
  ChevronRight,
  PersonStanding,
  GraduationCap,
  BookHeart,
  Dumbbell,
  ListChecks,
  CircleDot,
  Slash,
  FileText,
} from "lucide-react";
import { AddToHomeScreenGuide } from "@/components/AddToHomeScreenGuide";
import { InstallAppPrompt } from "@/components/InstallAppPrompt";
import { FeedbackBox } from "@/components/FeedbackBox";
import { HomeWeekSchedule } from "@/components/HomeWeekSchedule";
import { HomeCoachingCard } from "@/components/coaching/HomeCoachingCard";
import { WeeklyGoalsBar } from "@/components/goals/WeeklyGoalsBar";
import IconPicker from "@/components/IconPicker";
import ProfileAvatar from "@/components/ProfileAvatar";
import {
  isPhotoPicture,
  removeProfilePhoto,
  setCachedProfilePicture,
  uploadProfilePhoto,
} from "@/lib/profilePicture";
import Toast from "@/components/Toast";
import { BunnyVideoPlayer } from "@/components/BunnyVideoPlayer";
import {
  APP_VIDEO_COACH_NAME,
  libraryThumbnailPath,
  formatBunnyDuration,
  isBunnyPortraitVideo,
  resolveFeaturedHomeVideo,
} from "@/lib/bunnyStream";
import { useBunnyVideoMetadata } from "@/hooks/useBunnyVideoMetadata";
import { HallOfFameLeaderboard } from "@/components/academy/HallOfFameLeaderboard";
import { HomeCommunityCard } from "@/components/community/HomeCommunityCard";
import { HomeGoldenFeelsCard } from "@/components/feel/HomeGoldenFeelsCard";
import { NotificationBell } from "@/components/notifications/NotificationBell";
const INSTALL_BANNER_DISMISSED_KEY = 'homeInstallBannerDismissed';

export default function HomeDashboard() {
  const router = useRouter();
  
  // Re-initialize simply: Define const { user } = useAuth();
  const { user, refreshUser, profileLoading } = useAuth();
  
  // Verify User Object: Log user object to verify it's correctly identifying the user
  useEffect(() => {
    if (user?.id) {
      console.log('HomeDashboard: User object verified:', { id: user.id, email: user.email, fullName: user.fullName });
    } else {
      console.warn('HomeDashboard: No user.id available');
    }
  }, [user?.id]);
  
  // Add Fetch Guard: Use useRef guards similar to Academy page to prevent loops
  const dataFetched = useRef(false);
  
  // Toast state for non-blocking notifications
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' | 'warning' } | null>(null);
  
  // Map the User Object: Update to read name from user.full_name (or user.fullName if API transforms it)
  // Note: AuthContext maps full_name from database to fullName property, but check both for compatibility
  // Safe Fallback: If a name isn't found, default to showing 'Golfer' instead of 'Member'
  const displayName = user?.fullName || (user as any)?.full_name || 'Golfer';
  
  // Switch to camelCase: Create profile object with currentStreak (camelCase) to match the user object property name
  // The console logs show currentStreak is available in the user object (camelCase)
  // Remove Local State: No local state overrides - use the value directly from user.currentStreak
  // Map Property: Point the display to profile?.totalXP or user?.totalXP (using synchronized variable from AuthContext)
  const profile = useMemo(() => {
    // Update the Variable: Create profile object with currentStreak (camelCase) property to match user object
    // Data Source: Use user?.totalXP which is now properly synchronized from database xp column in AuthContext
    return {
      currentStreak: user?.currentStreak, // Use camelCase to match the user object property name
      totalXP: user?.totalXP, // Use synchronized totalXP from user object (mapped from database xp column)
      currentLevel: user?.currentLevel // Use synchronized currentLevel from user object
    };
  }, [user?.currentStreak, user?.totalXP, user?.currentLevel]);

  // Professional Wipe: Delete the entire getUserDisplayName function. Hard-code the name line to just say 'Member'
  // If I still see 'DEBUG' after this, I will know the deployment is failing
  
  // Profile modal state
  const [editedName, setEditedName] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);
  const [selectedIcon, setSelectedIcon] = useState<string | null>(user?.preferredIconId || null);
  const [isSavingIcon, setIsSavingIcon] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  
  // Snapshot Data Fetching State
  const [snapshotData, setSnapshotData] = useState<{
    total_xp: number | null;
    current_level: number | null;
    preferred_icon_id: string | null;
    starting_handicap: number | null;
    handicap: number | null;
  } | null>(null);

  // Fetch profile stats for XP, level, and icon
  useEffect(() => {
    let mounted = true;
    const fetchSnapshot = async () => {
      if (!user?.id) return;
      try {
        const { createClient } = await import("@/lib/supabase/client");
        const supabase = createClient();
        const { data, error } = await supabase
          .from("profiles")
          .select("total_xp, current_level, preferred_icon_id, starting_handicap, handicap")
          .eq("id", user.id)
          .single();
          
        if (error) {
          console.error("Error fetching snapshot data:", error);
        } else if (mounted && data) {
          setSnapshotData(data);
          if (data.preferred_icon_id) {
            setSelectedIcon(data.preferred_icon_id);
          }
        }
      } catch (err) {
        console.error("Failed to fetch snapshot:", err);
      }
    };
    fetchSnapshot();
    const onHomeRefresh = () => {
      void fetchSnapshot();
    };
    window.addEventListener("homeRefresh", onHomeRefresh);
    return () => {
      mounted = false;
      window.removeEventListener("homeRefresh", onHomeRefresh);
    };
  }, [user?.id]);
  
  // Removed unused streak RPC fetch since AuthContext manages streak
  
  // Initialize editedName when modal opens
  // Use Profile Data: Use user.fullName instead of hardcoded 'Member'
  useEffect(() => {
    if (showProfileModal) {
      setEditedName(user?.fullName || (user?.email ? user.email.split('@')[0] : ''));
    }
  }, [showProfileModal, user?.fullName, user?.email]);
  
  // Update selectedIcon when snapshot preferred_icon_id changes
  useEffect(() => {
    if (snapshotData?.preferred_icon_id) {
      setSelectedIcon(snapshotData.preferred_icon_id);
    } else if (user?.preferredIconId) {
      setSelectedIcon(user.preferredIconId);
    } else {
      setSelectedIcon(null); // Fallback to null
    }
  }, [snapshotData?.preferred_icon_id, user?.preferredIconId]);
  
  // Removed inline name editing - all editing happens in modal

  // Handle icon selection with instant UI feedback
  const handleIconSelect = async (iconId: string) => {
    if (!user?.id) return;
    
    const previousPicture = selectedIcon;
    setSelectedIcon(iconId);
    setIsSavingIcon(true);
    
    try {
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      
      const { error } = await supabase
        .from('profiles')
        .update({ preferred_icon_id: iconId })
        .eq('id', user.id);

      if (error) {
        console.error('Error updating preferred_icon_id:', error);
        // Revert on error
        setSelectedIcon(snapshotData?.preferred_icon_id || user?.preferredIconId || null);
        // Remove Browser Alerts: Use non-blocking Toast instead of alert()
        setToast({ message: 'Failed to update icon. Please try again.', type: 'error' });
        if (isPhotoPicture(iconId)) void removeProfilePhoto(supabase, iconId);
      } else {
        if (previousPicture !== iconId) void removeProfilePhoto(supabase, previousPicture);
        setCachedProfilePicture(user.id, iconId);
        // Optimistically update snapshotData
        setSnapshotData(prev => ({ ...(prev || ({} as any)), preferred_icon_id: iconId }));
        // Refresh user context to sync
        if (refreshUser) {
          await refreshUser();
        }
      }
    } catch (error) {
      console.error('Error saving icon:', error);
      setSelectedIcon(snapshotData?.preferred_icon_id || user?.preferredIconId || null);
      // Remove Browser Alerts: Use non-blocking Toast instead of alert()
      setToast({ message: 'Failed to update icon. Please try again.', type: 'error' });
    } finally {
      setIsSavingIcon(false);
    }
  };
  
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  const handlePhotoChosen = async (file: File | undefined) => {
    if (!file || !user?.id) return;
    setIsUploadingPhoto(true);
    try {
      const { createClient } = await import("@/lib/supabase/client");
      const value = await uploadProfilePhoto(createClient(), user.id, file);
      await handleIconSelect(value);
    } catch (error) {
      console.error('Error uploading profile photo:', error);
      setToast({ message: error instanceof Error ? error.message : 'Photo upload failed. Please try again.', type: 'error' });
    } finally {
      setIsUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  // Bulletproof Save: Update full_name and profile_icon in profiles table
  const handleProfileModalSave = async () => {
    if (!user?.id || !editedName.trim()) {
      // Remove Browser Alerts: Use non-blocking Toast instead of alert()
      setToast({ message: 'Please enter your name.', type: 'warning' });
      return;
    }
    
    setIsSavingName(true);
    setIsSavingIcon(true);
    
    try {
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      
      const newName = editedName.trim();
      
      // Add ID Logging: Check if the ID matches the database
      console.log('Current User ID:', user.id);
      console.log('Attempting to update full_name to:', newName);
      
      // Force Table Sync: Explicitly target the full_name column in the profiles table
      // The Save Command: Use exact logic as specified
      const { error: profileError } = await supabase
        .from('profiles')
        .update({ 
          full_name: newName,
          preferred_icon_id: selectedIcon || null
        })
        .eq('id', user.id);

      // Capture RLS Errors: Show error via non-blocking Toast
      if (profileError) {
        console.error('Error updating full_name:', profileError);
        console.error('Error code:', profileError.code);
        console.error('Error message:', profileError.message);
        console.error('Error details:', profileError.details);
        // Remove Browser Alerts: Use non-blocking Toast instead of alert()
        setToast({ message: `Error: ${profileError.message || 'Unknown error'} (Code: ${profileError.code || 'N/A'})`, type: 'error' });
        setIsSavingName(false);
        setIsSavingIcon(false);
        return;
      }
      
      console.log('Profile update successful!');

      // Close modal immediately
      setShowProfileModal(false);
      
      // Leaderboard Refresh: Fetch updated full_name and clear cache
      if (refreshUser) {
        await refreshUser();
      }
      
      // Force UI Update: Use router.refresh() so name updates everywhere instantly
      // This ensures the Dashboard and Academy leaderboard show the new name immediately (not cached)
      router.refresh();
    } catch (error) {
      console.error('Error saving profile:', error);
      // Remove Browser Alerts: Use non-blocking Toast instead of alert()
      setToast({ message: 'Failed to save profile. Please try again.', type: 'error' });
    } finally {
      setIsSavingName(false);
      setIsSavingIcon(false);
    }
  };
  
  // Remove Hardcoding: Delete any const totalXP = 0 placeholders that might be overriding the real data
  // Data Source: Use profile?.totalXP from the profile object instead of hardcoded state
  const [featuredHome] = useState(() => resolveFeaturedHomeVideo());
  const { metadata: bunnyVideoMetadata } = useBunnyVideoMetadata(
    featuredHome.bunnyVideoId,
  );
  const dailyVideoIsPortrait = isBunnyPortraitVideo(bunnyVideoMetadata);
  const dailyVideoTitle = featuredHome.label;
  const dailyVideoDuration = bunnyVideoMetadata?.lengthSeconds
    ? formatBunnyDuration(bunnyVideoMetadata.lengthSeconds)
    : "";
  const [featuredVideoExpanded, setFeaturedVideoExpanded] = useState(false);
  const featuredThumbUrl = libraryThumbnailPath(featuredHome.bunnyVideoId);
  const [leaderboardExpanded, setLeaderboardExpanded] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [installBannerHidden, setInstallBannerHidden] = useState(true);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).get('view') === 'leaderboard') {
      setLeaderboardExpanded(true);
    }
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstallBannerHidden(isStandalone || localStorage.getItem(INSTALL_BANNER_DISMISSED_KEY) === '1');
  }, []);

  const dismissInstallBanner = () => {
    localStorage.setItem(INSTALL_BANNER_DISMISSED_KEY, '1');
    setInstallBannerHidden(true);
  };
  // Fetch Guard removed
  
  // Calculate level and progress - Level 1 starts at 0 XP, Level 2 requires 100 XP
  // Locate the 'Total XP' display: Update the code to use the synchronized variable from profile or user
  const totalXP = snapshotData?.total_xp ?? profile?.totalXP ?? user?.totalXP ?? 0;
  // Add Log: Add console.log('XP SYNC CHECK:', profile?.totalXP) to confirm the value is being received from the database
  console.log('XP SYNC CHECK:', profile?.totalXP, 'user?.totalXP:', user?.totalXP, 'snapshotData?.total_xp:', snapshotData?.total_xp, 'calculated totalXP:', totalXP);
  
  // Exponential Growth: Level thresholds - Level 2 = 500 XP, Level 3 = 1500 XP, Level 4 = 3000 XP
  const getLevelInfo = (xp: number) => {
    if (xp < 500) {
      return { level: 1, xpForCurrentLevel: xp, xpNeededForNextLevel: 500, xpRemaining: 500 - xp };
    } else if (xp < 1500) {
      return { level: 2, xpForCurrentLevel: xp - 500, xpNeededForNextLevel: 1000, xpRemaining: 1500 - xp };
    } else if (xp < 3000) {
      return { level: 3, xpForCurrentLevel: xp - 1500, xpNeededForNextLevel: 1500, xpRemaining: 3000 - xp };
    } else {
      // Level 4+ (every 2000 XP after 3000)
      const level4XP = xp - 3000;
      const additionalLevels = Math.floor(level4XP / 2000);
      const level = 4 + additionalLevels;
      const xpInCurrentLevel = level4XP % 2000;
      return { level, xpForCurrentLevel: xpInCurrentLevel, xpNeededForNextLevel: 2000, xpRemaining: 2000 - xpInCurrentLevel };
    }
  };
  
  const levelInfo = getLevelInfo(totalXP);
  // Database Sync: Pull level directly from database columns
  const currentLevel = snapshotData?.current_level ?? profile?.currentLevel ?? user?.currentLevel ?? levelInfo.level;
  const xpRemaining = levelInfo.xpRemaining;
  
  // Add Verification: Add a simple console.log to confirm it's no longer undefined
  // Switch to camelCase: Log profile.currentStreak (camelCase) to verify it matches the user object property
  console.log('Banner Displaying Streak:', profile?.currentStreak, 'user.currentStreak:', user?.currentStreak);
  
  // Wrap return in try-catch to prevent crashes
  try {
    return (
      <>
        {/* Remove Browser Alerts: Non-blocking Toast notification instead of alert() */}
        {toast && (
          <Toast
            message={toast.message}
            type={toast.type}
            onClose={() => setToast(null)}
          />
        )}
        <InstallAppPrompt />
        <div className="flex-1 w-full flex flex-col bg-gray-50">
          <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-32 w-full">
            <div className="w-full max-w-md mx-auto">
        {/* Profile Modal - Opens when avatar is clicked */}
        {/* Kill Invisible Overlays: Add pointer-events-none to backdrop so it doesn't block Navbar */}
        {/* Z-Index Check: Modal z-40 is lower than Navbar z-[60] so navigation is never covered */}
        {showProfileModal && (
          <div className="fixed inset-0 bg-black/50 z-40 flex items-center justify-center p-4 pointer-events-auto" onClick={() => setShowProfileModal(false)}>
            <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-2xl font-bold text-gray-900">Edit Profile</h2>
                <button
                  onClick={() => setShowProfileModal(false)}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              {/* Name Input */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Your Name
                </label>
                <input
                  type="text"
                  value={editedName}
                  onChange={(e) => setEditedName(e.target.value)}
                  className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#014421] focus:border-[#014421]"
                  placeholder="Enter your name"
                  autoFocus
                />
              </div>
              
              <div className="mb-4">
                <p className="block text-sm font-medium text-gray-700 mb-2">Profile Picture</p>
                <div className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50 p-3">
                  <ProfileAvatar picture={selectedIcon} name={editedName || user?.fullName} size={56} />
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      disabled={isUploadingPhoto || isSavingIcon}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#014421] px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#013320] disabled:opacity-60"
                    >
                      {isUploadingPhoto ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                      {isUploadingPhoto ? 'Uploading…' : isPhotoPicture(selectedIcon) ? 'Change photo' : 'Upload photo'}
                    </button>
                    <p className="mt-1 text-xs text-gray-500">Or pick an emblem below.</p>
                  </div>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handlePhotoChosen(e.target.files?.[0])}
                  />
                </div>
              </div>

              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Choose Your Emblem
                </label>
                <IconPicker selectedIcon={selectedIcon} onSelectIcon={handleIconSelect} />
              </div>
              
              {/* Action Buttons */}
              <div className="flex gap-3">
                <button
                  onClick={() => setShowProfileModal(false)}
                  className="px-4 py-3 border-2 border-gray-300 text-gray-700 rounded-lg font-semibold hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleProfileModalSave}
                  disabled={isSavingName || !editedName.trim()}
                  className="flex-1 px-4 py-3 bg-[#014421] text-white rounded-lg font-semibold hover:bg-[#013320] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSavingName ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          </div>
        )}
        
        {/* Top Section - Premium Header */}
        {/* Alignment: Use flexbox container (flex justify-between items-center) to ensure name is on left and streak is perfectly aligned on right */}
        <div className="pt-2 pb-4 flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowProfileModal(true)}
              aria-label="Edit profile"
              className="relative w-14 h-14 rounded-full ring-2 ring-gray-100 shadow-sm flex items-center justify-center bg-white cursor-pointer hover:ring-[#014421] transition-all"
            >
              {(() => {
                // 'flame' is a legacy database artifact, not a real emblem
                const picture = snapshotData?.preferred_icon_id ?? user?.preferredIconId ?? null;
                return picture && picture !== 'flame' ? (
                  <ProfileAvatar picture={picture} name={displayName} size={isPhotoPicture(picture) ? 56 : 46} />
                ) : (
                  <User className="w-8 h-8 text-gray-400" strokeWidth={2.5} />
                );
              })()}
              <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#FFA500] ring-2 ring-white">
                <Camera className="h-3 w-3 text-white" strokeWidth={2.5} />
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-gray-400 text-xs">Welcome back,</p>
              <p className="text-gray-900 font-bold text-xl mt-1 truncate">
                <span>{displayName}</span>
              </p>
              {/* Level sits under the name — keeps the chosen emblem/photo clean. */}
              <Link
                href="/skill-history/xp"
                className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-[#014421]/8 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#014421] ring-1 ring-[#014421]/15 hover:bg-[#014421]/15"
              >
                Level {currentLevel}
                <span className="font-semibold text-[#014421]/55">
                  {xpRemaining > 0 ? `${xpRemaining} XP to next` : "Maxed"}
                </span>
              </Link>
            </div>
          </div>
          
          <div className="flex shrink-0 items-center gap-1.5">
            <NotificationBell />
            {/* Streak stays on the right — not overlaid on the logo. */}
            <div
              className="px-3 py-1.5 rounded-full flex items-center gap-1.5"
              style={{
                backgroundColor: "#FFA500",
                boxShadow: "0 2px 8px rgba(255, 165, 0, 0.2)",
              }}
            >
              <Flame className="w-3.5 h-3.5 text-white" />
              <span className="text-white text-sm font-semibold">
                {(profile?.currentStreak || 0)} day{(profile?.currentStreak || 0) !== 1 ? "s" : ""}
              </span>
            </div>
          </div>
        </div>

        <HomeCoachingCard />

        {/* Coach Administration - visible for authorized coaches only */}
        {(['bdowd@pgamember.org.au', 'allendowd86@gmail.com'].includes((user?.email || '').toLowerCase().trim())) && (
          <div className="mb-4 w-full space-y-2 px-4">
            <Link
              href="/dashboard/coach/bookings"
              className="flex w-full items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3.5 shadow-sm transition-colors hover:bg-stone-50"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                <Calendar className="h-5 w-5 text-[#014421]" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-bold text-stone-900">Diary</span>
                <span className="block truncate text-xs text-stone-500">Day, week, and month. Not open to students yet</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-stone-300" aria-hidden />
            </Link>
            <Link
              href="/dashboard/coach/clinic"
              className="flex w-full items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3.5 shadow-sm transition-colors hover:bg-stone-50"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                <GraduationCap className="h-5 w-5 text-[#014421]" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-bold text-stone-900">Junior clinic</span>
                <span className="block truncate text-xs text-stone-500">Thursday roll, then email the club</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-stone-300" aria-hidden />
            </Link>
            <Link
              href="/dashboard/coach/invoice"
              className="flex w-full items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3.5 shadow-sm transition-colors hover:bg-stone-50"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                <FileText className="h-5 w-5 text-[#014421]" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-bold text-stone-900">Invoice</span>
                <span className="block truncate text-xs text-stone-500">Dates per student, then email the club PDF</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-stone-300" aria-hidden />
            </Link>
            <Link
              href="/dashboard/coach"
              className="flex w-full items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3.5 shadow-sm transition-colors hover:bg-stone-50"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                <Users className="h-5 w-5 text-[#014421]" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-bold text-stone-900">Player reports</span>
                <span className="block truncate text-xs text-stone-500">Open the session brief before every lesson</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-stone-300" aria-hidden />
            </Link>
            <Link
              href="/dashboard/coach/cadet"
              className="flex w-full items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3.5 shadow-sm transition-colors hover:bg-stone-50"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                <GraduationCap className="h-5 w-5 text-[#014421]" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-bold text-stone-900">Cadet Program</span>
                <span className="block truncate text-xs text-stone-500">
                  Skill board · draft · players can&apos;t see this yet
                </span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-stone-300" aria-hidden />
            </Link>
          </div>
        )}

        <HomeWeekSchedule />

        {/* Quick actions */}
        <div className="w-full px-4 mb-6 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => router.push('/log-round')}
              className="flex items-center justify-center gap-2 text-white font-semibold py-3.5 rounded-xl shadow-md hover:shadow-lg transition-all hover:scale-[1.02]"
              style={{ backgroundColor: '#FFA500' }}
            >
              <Flag className="h-4 w-4 shrink-0" aria-hidden />
              Log Round
            </button>
            <button
              type="button"
              onClick={() => router.push('/practice')}
              className="flex items-center justify-center gap-2 text-white font-semibold py-3.5 rounded-xl shadow-md hover:shadow-lg transition-all hover:scale-[1.02]"
              style={{ backgroundColor: '#FFA500' }}
            >
              <Target className="h-4 w-4 shrink-0" aria-hidden />
              Practice
            </button>
          </div>
          <WeeklyGoalsBar href="/goals" />

          <div className="space-y-3">
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-stone-400">Go to</p>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    { label: 'Combine', icon: Crosshair, href: '/practice?plan=combine' },
                    { label: 'Stats', icon: BarChart3, href: '/stats' },
                    { label: 'Gym', icon: Dumbbell, href: '/weight-training' },
                    { label: 'Habits', icon: ListChecks, href: '/habits' },
                  ] as const
                ).map(({ label, icon: Icon, href }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => router.push(href)}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-1 py-3 text-center shadow-sm transition-colors hover:bg-stone-50 active:bg-stone-100"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#014421]/10">
                      <Icon className="h-5 w-5 text-[#014421]" aria-hidden />
                    </span>
                    <span className="text-[11px] font-bold leading-tight text-stone-800">{label}</span>
                  </button>
                ))}
              </div>
            </div>

            {(
              [
                {
                  title: 'Practice tools',
                  items: [
                    { label: 'Drill Library', icon: BookOpen, href: '/practice?plan=library' },
                    { label: 'Year Calendar', icon: Calendar, href: '/practice/year-calendar' },
                    { label: 'Fuel Planner', icon: Apple, href: '/practice?plan=fuel' },
                    { label: 'Mobility', icon: PersonStanding, href: '/practice/mobility-screen' },
                    { label: 'Routine Builder', icon: ListChecks, href: '/practice/routine-builder' },
                    { label: 'Swing Analyzer', icon: Camera, href: '/practice/swing-analyzer' },
                  ],
                },
                {
                  title: 'On-course & fitting',
                  items: [
                    { label: 'Virtual Caddie', icon: Bot, href: '/virtual-caddie' },
                    { label: 'Putt Calc', icon: Ruler, href: '/putting-calculator' },
                    { label: 'Approach Sim', icon: Target, href: '/practice/approach-shot-simulator' },
                    { label: 'Ball Selector', icon: CircleDot, href: '/practice/ball-selector' },
                    { label: 'Shaft Fit', icon: Slash, href: '/practice/shaft-identifier' },
                    { label: 'Wedge Clock', icon: Timer, href: '/practice/wedge-clock' },
                  ],
                },
                {
                  title: 'Tempo & feel',
                  items: [
                    { label: 'Swing Tempo', icon: Timer, href: '/full-swing-tempo' },
                    { label: 'Chip Tempo', icon: Flag, href: '/short-game-tempo' },
                    { label: 'Feel Log', icon: BookHeart, href: '/feel-log' },
                  ],
                },
              ] as const
            ).map((group) => (
              <div key={group.title}>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-stone-400">
                  {group.title}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {group.items.map(({ label, icon: Icon, href }) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => router.push(href)}
                      className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-1.5 py-3 text-center shadow-sm transition-colors hover:bg-stone-50 active:bg-stone-100"
                    >
                      <Icon className="h-5 w-5 text-[#014421]" aria-hidden />
                      <span className="text-[11px] font-semibold leading-tight text-stone-700">{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Featured video — compact until tapped, then full player */}
        <div className="w-full px-4 mb-4">
          <div
            className="mx-auto w-full max-w-[380px] overflow-hidden bg-white"
            style={{
              borderRadius: "16px",
              boxShadow: "0 8px 24px rgba(0, 0, 0, 0.08)",
            }}
          >
            {featuredVideoExpanded ? (
              <div
                className={`relative w-full overflow-hidden bg-black ${
                  dailyVideoIsPortrait ? "aspect-[9/16]" : "aspect-video"
                }`}
              >
                <BunnyVideoPlayer
                  videoId={featuredHome.bunnyVideoId}
                  fill
                  autoplay
                />
                <button
                  type="button"
                  onClick={() => setFeaturedVideoExpanded(false)}
                  className="absolute right-2 top-2 z-10 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm hover:bg-black/80"
                  aria-label="Close video"
                >
                  Close
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setFeaturedVideoExpanded(true)}
                className="group relative block w-full overflow-hidden bg-stone-900 text-left aspect-[16/10]"
                aria-label={`Play ${dailyVideoTitle}`}
              >
                {featuredThumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={featuredThumbUrl}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover object-[center_42%] transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-[#014421] to-stone-900" />
                )}
                <div className="absolute inset-0 bg-black/25" />
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FFA500] text-white shadow-lg transition-transform group-hover:scale-105">
                    <Play className="h-6 w-6 fill-current ml-0.5" aria-hidden />
                  </span>
                </span>
                {dailyVideoDuration ? (
                  <span className="absolute bottom-2 right-2 rounded bg-black/70 px-2 py-1 text-xs text-white backdrop-blur-sm">
                    {dailyVideoDuration}
                  </span>
                ) : null}
              </button>
            )}
            <div className="p-4">
              <button
                type="button"
                onClick={() =>
                  featuredVideoExpanded
                    ? router.push(`/library?drill=${featuredHome.libraryDrillId}`)
                    : setFeaturedVideoExpanded(true)
                }
                className="mb-1 block w-full text-left text-lg font-bold tracking-tight transition-opacity hover:opacity-80"
                style={{
                  color: "#014421",
                  fontFamily: "system-ui, -apple-system, sans-serif",
                  fontWeight: 700,
                  letterSpacing: "-0.02em",
                }}
              >
                {dailyVideoTitle}
              </button>
              <p className="text-sm text-gray-500">{APP_VIDEO_COACH_NAME}</p>
              {!featuredVideoExpanded ? (
                <p className="mt-1 text-xs text-stone-400">Tap to play</p>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    router.push(`/library?drill=${featuredHome.libraryDrillId}`)
                  }
                  className="mt-2 text-xs font-semibold text-[#FFA500] hover:underline"
                >
                  Open in Library
                </button>
              )}
            </div>
          </div>
        </div>

        <HallOfFameLeaderboard
          compact
          expanded={leaderboardExpanded}
          onExpandedChange={setLeaderboardExpanded}
        />

        <HomeCommunityCard />
        <HomeGoldenFeelsCard />

        <div className="w-full px-4 mb-4 space-y-3">
          {!installBannerHidden ? (
            installGuideOpen ? (
              <div className="relative">
                <AddToHomeScreenGuide />
                <button
                  type="button"
                  onClick={() => setInstallGuideOpen(false)}
                  className="absolute right-3 top-3 rounded-full p-1 text-gray-400 hover:bg-gray-100"
                  aria-label="Close install guide"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-white px-4 py-3 shadow-sm">
                <Smartphone className="h-5 w-5 shrink-0 text-[#014421]" aria-hidden />
                <button type="button" onClick={() => setInstallGuideOpen(true)} className="min-w-0 flex-1 text-left">
                  <p className="text-sm font-semibold text-gray-900">Save app to your phone</p>
                  <p className="text-xs text-gray-500">Tap to see how</p>
                </button>
                <button
                  type="button"
                  onClick={dismissInstallBanner}
                  className="rounded-full p-1 text-gray-400 hover:bg-gray-100"
                  aria-label="Dismiss"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )
          ) : null}

          {feedbackOpen ? (
            <div className="relative">
              <FeedbackBox />
              <button
                type="button"
                onClick={() => setFeedbackOpen(false)}
                className="absolute right-3 top-3 rounded-full p-1 text-gray-400 hover:bg-gray-100"
                aria-label="Close feedback"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setFeedbackOpen(true)}
              className="flex w-full items-center justify-center gap-2 py-2 text-sm font-medium text-gray-500 hover:text-[#014421]"
            >
              <MessageSquare className="h-4 w-4" aria-hidden />
              Send feedback
            </button>
          )}
        </div>

            </div>
          </div>
        </div>
      </>
  );
  } catch (error) {
    console.error('Error rendering HomeDashboard:', error);
    // Kill Invisible Overlays: Add pointer-events-none to error div so it doesn't block Navbar
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 pointer-events-none">
        <div className="text-center pointer-events-auto">
          <p className="text-gray-600 mb-4">Something went wrong. Please refresh the page.</p>
          <button 
            onClick={() => {}} 
            className="px-4 py-2 bg-[#014421] text-white rounded-lg"
          >
            Refresh
          </button>
        </div>
      </div>
    );
  }
}


