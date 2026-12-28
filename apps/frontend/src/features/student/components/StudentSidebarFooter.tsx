import studentSidebar from '@/assets/student-sidebar.webp';
import { LogoutButton } from '@/features/auth/components/LogoutButton';

export function StudentSidebarFooter({ compact = false }: { compact?: boolean }) {
  return (
    <div className="mt-auto grid gap-2 pt-6">
      {!compact && (
        <div className="rounded-lg bg-brand-coral p-3">
          <img src={studentSidebar} alt="" width={420} height={347} className="h-auto w-full" />
        </div>
      )}
      <LogoutButton iconOnly={compact} className={compact ? 'mx-auto hidden lg:grid' : 'w-full'} />
    </div>
  );
}
