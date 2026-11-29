import studentSidebar from '@/assets/student-sidebar.webp';
import { LogoutButton } from '@/features/auth/components/LogoutButton';

export function StudentSidebarFooter() {
  return (
    <div className="mt-auto grid gap-2 pt-6">
      <div className="rounded-[22px] bg-brand-coral px-3 pt-3.5 pb-2">
        <img src={studentSidebar} alt="" width={420} height={347} className="h-auto w-full" />
      </div>
      <LogoutButton className="w-full" />
    </div>
  );
}
