import { Breadcrumb } from '@/components/ui/breadcrumb';
import { PATHS } from '@/lib/paths';
import { AssetUploadForm } from '../components/AssetUploadForm';
import { usePageTitle } from '@/lib/use-page-title';

export function AssetUploadPage() {
  usePageTitle('Upload asset', 'Asset Library');
  return (
    <div className="max-w-7xl space-y-6">
      <Breadcrumb
        items={[{ label: 'Asset Library', to: PATHS.admin.assets }, { label: 'Upload asset' }]}
      />
      <AssetUploadForm />
    </div>
  );
}
