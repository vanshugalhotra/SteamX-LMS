import studentSidebar from '@/assets/student-sidebar.webp';
import { LogoutButton } from '@/features/auth/components/LogoutButton';

export function StudentSidebarFooter({ compact = false }: { compact?: boolean }) {
  return (
    <div className="mt-auto grid gap-2 pt-6">
      {!compact && (
        <div className="rounded-[22px] bg-brand-coral px-3 pt-3.5 pb-2">
          <img src={studentSidebar} alt="" width={420} height={347} className="h-auto w-full" />
        </div>
      )}
      <LogoutButton
        iconOnly={compact}
        className={compact ? 'mx-auto hidden size-9 lg:grid' : 'w-full'}
      />
    </div>
  );
}
