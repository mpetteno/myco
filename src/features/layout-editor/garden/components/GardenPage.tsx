import { WorkspaceHelp, useWorkspaceHelp } from '@/shared/navigation/WorkspaceHelp';

import { type GardenEditorProps, GardenEditor } from './GardenEditor';

export function GardenPage(props: GardenEditorProps) {
  const help = useWorkspaceHelp();
  if (help) return <GardenEditor {...props} />;
  return (
    <WorkspaceHelp>
      <GardenEditor {...props} />
    </WorkspaceHelp>
  );
}
