import { useState } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { Sheet } from '../../shared/ui/Sheet';
import { Button } from '../../shared/ui/Button';
import { TextField } from '../../shared/ui/TextField';
import { GardenLocationForm } from '../gardens/GardenLocationForm';
import { GardenSharingPanel } from '../sharing/GardenSharingPanel';
import { DeleteGardenDialog } from '../gardens/DeleteGardenDialog';
import type { SavedGarden } from '../gardens/gardenDocument';
import { saveGardenLocation, saveGardenName } from '../gardens/gardenRepository';
import { timelineError } from './timelineRepository';

export function GardenSettingsDialog({garden,userId,onClose,onSaved,onDelete,onReload}:{garden:SavedGarden;userId:string;onClose:()=>void;onSaved:(garden:SavedGarden)=>void;onDelete?:(garden:SavedGarden)=>Promise<void>;onReload:()=>Promise<void>}){
  const {t}=useI18n();
  const [section,setSection]=useState<'menu'|'name'|'location'|'share'|'delete'>('menu'),[name,setName]=useState(garden.name),[pending,setPending]=useState(false),[error,setError]=useState('');
  if(section==='delete')return <DeleteGardenDialog name={garden.name} onCancel={()=>setSection('menu')} onDelete={async()=>{await onDelete?.(garden);onClose();}} onReload={onReload}/>;
  async function save(action:()=>Promise<SavedGarden>){if(pending)return;setPending(true);setError('');try{onSaved(await action());onClose();}catch(problem){const failure=timelineError(problem);setError(failure.translationKey?t(failure.translationKey):failure.message);}finally{setPending(false);}}
  return <Sheet title={t('workspace.settings')} dismissible={!pending} onClose={onClose}><div className="space-y-3">{error&&<p role="alert">{error}</p>}
    {section==='menu'&&<><Button variant="secondary" onClick={()=>setSection('name')}>{t('editor.renameGarden')}</Button><Button variant="secondary" onClick={()=>setSection('location')}>{t('location.title')}</Button><Button variant="secondary" onClick={()=>setSection('share')}>{t('editor.shareGarden')}</Button>{garden.ownerId===userId&&onDelete&&<Button variant="danger" onClick={()=>setSection('delete')}>{t('editor.deleteGarden')}</Button>}</>}
    {section==='name'&&<form onSubmit={event=>{event.preventDefault();void save(()=>saveGardenName(garden,name));}} className="space-y-3"><TextField id="garden-identity-name" label={t('workspace.identityName')} required maxLength={100} value={name} disabled={pending} onChange={event=>setName(event.target.value)}/><Button disabled={pending}>{t('catalogue.save')}</Button></form>}
    {section==='location'&&<div inert={pending}><GardenLocationForm initial={garden.location} onSave={location=>void save(()=>saveGardenLocation(garden,location))}/></div>}
    {section==='share'&&<GardenSharingPanel gardenId={garden.id} isOwner={garden.ownerId===userId}/>}
  </div></Sheet>;
}
