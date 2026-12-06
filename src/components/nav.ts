export interface NavItem { href: string; label: string; icon: string }
export interface NavGroup { id: string; title: string | null; items: NavItem[]; collapsible?: boolean }

export const NAV_GROUPS: NavGroup[] = [
  { id: "main", title: null, items: [
    { href: "/", label: "الرئيسية", icon: "🏠" },
    { href: "/today", label: "خطتي اليوم", icon: "📅" },
  ] },
  { id: "learn", title: "التعلّم", collapsible: true, items: [
    { href: "/lessons", label: "الدروس", icon: "📘" },
    { href: "/words", label: "الكلمات", icon: "🔤" },
    { href: "/my-words", label: "كلماتي", icon: "⭐" },
    { href: "/stories", label: "القصص", icon: "📖" },
  ] },
  { id: "skills", title: "المهارات", collapsible: true, items: [
    { href: "/listening", label: "الاستماع", icon: "🎧" },
    { href: "/writing", label: "الكتابة", icon: "✍️" },
    { href: "/speaking", label: "التحدث", icon: "🎤" },
  ] },
  { id: "me", title: "حسابي", items: [
    { href: "/progress", label: "تقدمي", icon: "📈" },
    { href: "/settings", label: "الإعدادات", icon: "⚙️" },
  ] },
];
export const NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);
