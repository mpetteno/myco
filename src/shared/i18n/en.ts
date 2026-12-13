import { referenceMessages } from '@/features/catalogue-reference/referenceText';
import { catalogueTransferMessages } from '@/features/catalogue/catalogueTransferMessages';
import { composterMessages } from '@/features/composters/composterMessages';
import { noteMessages } from '@/features/garden-notes/noteMessages';
import { greenManureMessages } from '@/features/garden-timeline/greenManureMessages';
import { phoneMessages } from '@/features/garden-timeline/phoneMessages';
import { plantOutcomeMessages } from '@/features/garden-timeline/plantOutcomeMessages';
import { groundMessages } from '@/features/ground-work/groundMessages';
import { guideMessages } from '@/features/guide/guideMessages';
import { mulchMessages } from '@/features/mulch/mulchMessages';
import { seedbedMessages } from '@/features/seedbed/seedbedMessages';
import { planningMessages } from '@/features/suggestions/planningMessages';
import { suggestionMessages } from '@/features/suggestions/suggestionMessages';
import { taskWorkMessages } from '@/features/work-calendar/taskWorkMessages';

import { translationMessages } from './catalogueMessages';
import { editorMessages } from './editorMessages';
import { gardenWorkspaceMessages } from './gardenWorkspaceMessages';
import { languageMessages } from './languageMessages';
import { plantingValidationMessages } from './plantingValidationMessages';
import { timelineMessages } from './timelineMessages';
import { calendarSyncMessages, uiMessages } from './uiMessages';
export const en = {
  ...plantOutcomeMessages,
  ...phoneMessages,
  ...taskWorkMessages,
  ...uiMessages,
  ...calendarSyncMessages,
  ...groundMessages,
  ...noteMessages,
  ...composterMessages,
  ...mulchMessages,
  ...gardenWorkspaceMessages,
  ...greenManureMessages,
  ...guideMessages,
  ...languageMessages,
  ...timelineMessages,
  ...translationMessages,
  ...catalogueTransferMessages,
  ...editorMessages,
  ...plantingValidationMessages,
  'catalogue.accessAdmin': 'Shared across all gardens. You can add, edit and remove entries.',
  'catalogue.accessReader': 'Shared across all gardens. Catalogue administrators manage these entries.',
  'catalogue.viewPlant': 'View plant',
  'catalogue.planningGuidance': 'Spacing and companion rules are recommendations; planning allows exceptions.',
  'catalogue.mixtureGuidance':
    'Mixtures combine crops or cultivars by percentage of seed weight. Green manure areas specify grams per m².',
  'catalogue.removeCropGuidance':
    'Its care, planting depths, companion rules, rotations and calendar guidance will also be removed. Cultivars and seed mixtures must be updated first.',
  'catalogue.familyInUse':
    'This family is used by crops or relationship rules. Update those references before removing it.',
  'catalogue.cropInUse':
    'This crop is used by cultivars, seed mixtures or living mulch. Update those references before removing it.',
  'catalogue.categoryInUse':
    'This category is used by materials or enabled living-mulch plants. Update those references before removing it.',
  'catalogue.livingManaged': 'Living mulch comes from the flag on crops and cultivars in the plant catalogue.',
  'catalogue.noLivingPlants': 'No plants are enabled for living mulch yet.',
  'catalogue.noMatchingLiving': 'No matching living mulch plants.',
  'catalogue.browseEntries': 'Browse entries',
  'catalogue.relatedEntries': 'Related plants',
  'catalogue.previousEntry': 'Previous',
  'catalogue.nextEntry': 'Next',
  'catalogue.openFamily': 'Open family {name}',
  'catalogue.openCrop': 'Open crop {name}',
  'catalogue.openCultivar': 'Open cultivar {name}',
  'catalogue.parentFamily': 'Family: {name}',
  'catalogue.parentCrop': 'Crop: {name}',
  'catalogue.relatedCrops': 'Crops in this family ({count})',
  'catalogue.relatedCultivars': 'Cultivars of this crop ({count})',
  'catalogue.noRelatedCrops': 'No crops in this family yet.',
  'catalogue.noRelatedCultivars': 'No cultivars of this crop yet.',
  'catalogue.entryUnavailable': 'This entry is no longer available. Return to the catalogue and refresh.',
  'planting.filterFamily': 'Filter by family',
  'planting.searchCropsCultivars': 'Search crops and cultivars',
  'planting.allFamilies': 'All families',
  'planting.chooseFilteredCrop': 'Choose a crop in this family',
  'planting.noCrops': 'No crops are available in the catalogue.',
  'planting.noFamilyCrops': 'No crops in this family.',
  'planting.currentOutsideFilter': 'Current planting: {name}. Choose a crop to replace it.',
  'planting.savedReference': '{name} (saved reference)',
  'keyboard.areaCopied': 'Copied “{name}”.',
  'keyboard.areaPasted': 'Pasted “{name}”.',
  'keyboard.areaNoSpace':
    'This area cannot be pasted here. Check available space, the area limit and any invalid settings.',
  ...suggestionMessages,
  ...planningMessages,
  ...seedbedMessages,
  ...referenceMessages,
  'location.title': 'Garden location',
  'location.region': 'Region',
  'location.chooseRegion': 'Choose a region',
  'location.city': 'City (optional)',
  'location.required': 'Choose a supported garden region.',
  'location.failed': 'Could not save the garden location. Try again.',
  'location.save': 'Save location',
  'location.calendar': 'Garden growing calendar',
  'location.missing': 'Choose a garden region to load regional guidance.',
  'location.calendarFailed': 'Could not load calendar guidance. Try again.',
  'location.noCalendar': 'No calendar covers this location.',
  'location.noGuidance': 'No guidance has been published for this selection yet.',

  'catalogue.cancelEdit': 'Cancel',
  'catalogue.companionSuggestion': 'Companion suggestion',
  'catalogue.unsavedOverride': 'Unsaved override',
  'catalogue.suggestedCompanions': 'Suggestions',
  'catalogue.favourablePredecessors': 'Favourable after',
  'catalogue.avoidPredecessors': 'Avoid after',
  'catalogue.unknownPlant': 'Unknown plant',
  'catalogue.noLinkedPlants': 'No plants linked.',
  'catalogue.moveRelationship': 'Move {name} to {list}',
  'catalogue.undoRelationship': 'Restore {name}',
  'catalogue.addToRelationship': 'Add to {list}',
  'catalogue.chooseLinkedPlant': 'Choose a crop, cultivar or family',
  'catalogue.relationshipInheritance':
    'Inherited links come from the crop or family. Move them to the other list to create an override. Removing an override restores the inherited recommendation after saving.',
  'catalogue.useCrop': 'Use crop default',
  'catalogue.editPageHint': 'Edit the fields below. Save all changes together when you’re done.',
  'catalogue.readPageHint': 'Crop details and growing recommendations.',
  'catalogue.inheritPageHint':
    'Empty fields use the crop’s recommendation. Editing inherited relationships or calendar activities creates a cultivar override.',
  'catalogue.depthPageHint':
    'Depths are in centimetres. Leave a depth empty to use the crop default, or leave it unknown when there is no default.',
  'catalogue.rotationPageHint': 'Choose the crops or families that should precede this crop.',
  'catalogue.automatic': 'Automatic',
  'catalogue.rotationException': 'Exception to the automatic family rule',
  'catalogue.automaticRotationHint':
    'Own family is avoided automatically. Explicit rules take precedence; rotation intervals still apply.',
  'catalogue.companionTarget': 'Companion crop, cultivar or family',
  'catalogue.previousTarget': 'Previous crop, cultivar or family',
  'catalogue.addCompanion': 'Add companion',
  'catalogue.addRotation': 'Add rotation',
  'catalogue.addCalendarActivity': 'Add calendar activity',
  'catalogue.willRemove': 'Will be removed when you save.',
  'catalogue.undo': 'Undo',
  'catalogue.savingAll': 'Saving all changes…',
  'catalogue.savedAll': 'All changes saved.',
  'catalogue.unsaved': 'Unsaved changes',
  'catalogue.noChanges': 'No unsaved changes',
  'catalogue.discardChanges': 'Discard changes',
  'catalogue.saveAll': 'Save',
  'catalogue.details': 'Details',
  'catalogue.viewDetails': 'View details',
  'catalogue.editDetails': 'Edit details',
  'catalogue.guidance': 'Growing guidance',
  'catalogue.inherited': 'Inherited',
  'catalogue.override': 'Override',
  'catalogue.caution': 'Caution',
  'catalogue.cultivarOptional': 'Cultivar (optional)',
  'catalogue.unspecifiedCultivar': 'Unspecified cultivar',
  'catalogue.cropOrCultivar': 'Crop or cultivar',
  'catalogue.title': 'Catalogue',
  'catalogue.seedMixtures': 'Seed mixtures',
  'catalogue.backToGardens': 'Back to gardens',
  'catalogue.description': 'Browse plants, growing guidance and mulch materials.',
  'catalogue.pageSection': 'Catalogue section',
  'catalogue.plants': 'Plants',
  'catalogue.families': 'Families',
  'catalogue.crops': 'Crops',
  'catalogue.companions': 'Companions',
  'catalogue.calendar': 'Calendar',
  'catalogue.mulch': 'Mulch',
  'catalogue.materials': 'Mulch materials',
  'catalogue.finishEdit': 'Finish your current edit before changing section or returning to gardens.',
  'catalogue.scientificName': 'Scientific name (optional)',
  'catalogue.livingEligible': 'Can be used as living mulch',
  'catalogue.loadingReference': 'Loading reference guidance…',
  'catalogue.section': 'Reference section',
  'catalogue.inheritance':
    'Cultivars inherit crop guidance. Empty overrides use the crop recommendation; missing crop guidance is unknown.',
  'catalogue.search': 'Search reference guidance',
  'catalogue.addEntry': 'Add entry',
  'catalogue.edit': 'Edit',
  'catalogue.noEntries': 'No matching entries.',
  'catalogue.refresh': 'Refresh catalogue',
  'catalogue.monthWindows': 'Month ranges (1–12)',
  'catalogue.noWindows':
    'No month ranges means this activity does not apply. Cultivar entries replace the matching crop activity and planting method.',
  'catalogue.startMonth': 'Start month',
  'catalogue.endMonth': 'End month',
  'catalogue.addWindow': 'Add month range',
  'catalogue.removeWindow': 'Remove',
  'catalogue.save': 'Save entry',
  'catalogue.cancel': 'Back to catalogue',
  'catalogue.reference': 'Cultivars, care and calendars',
  'catalogue.back': 'Families, crops and companions',
  'catalogue.savedPlant': 'Current saved plant reference',
  'catalogue.category': 'Mulch category',
  'catalogue.unclassified': 'Unclassified',
  'catalogue.livingPlant': 'Living mulch plant',
  'catalogue.choosePlant': 'Choose an eligible crop or cultivar',
  'catalogue.categories': 'Manage mulch categories',
  'catalogue.remove': 'Remove',
  'catalogue.removeNamed': 'Remove {name}',
  'catalogue.removeTitle': 'Remove {name}?',
  'catalogue.removeDescription':
    'This removes the entry from the catalogue. Existing garden plans, activities and history keep their saved references.',
  'catalogue.removeCultivarGuidance':
    'Its cultivar-specific care, planting depths, companion rules, rotations and calendar guidance will also be removed.',
  'catalogue.confirmRemove': 'Remove from catalogue',
  'catalogue.cancelRemoval': 'Cancel',
  'catalogue.removing': 'Removing…',
  'catalogue.removed': 'Catalogue entry removed.',
  'catalogue.removalFailed': 'Could not remove this entry. Check your connection and try again.',
  'catalogue.removalAdminOnly': 'Only catalogue administrators can remove entries. Refresh to check your access.',
  'catalogue.removalStale':
    'This entry changed or was already removed. Cancel and refresh the catalogue before trying again.',
  'catalogue.cultivarInUse':
    'This cultivar is used by a living mulch type or seed mixture. Change or remove that reference first.',
  'catalogue.removalInUse': 'This entry is used by another catalogue item. Update that reference before removing it.',

  'record.bedLabel': 'Bed',
  'validation.eventDate': 'Choose a valid event date.',
  'validation.eventTitle': 'Enter a title of 1 to 120 characters.',
  'validation.eventNotes': 'Keep event notes within 2000 characters.',
  'history.accessRemoved': 'This garden or history event is no longer available, or your access was removed.',
  'history.conflict':
    'The garden, history record or activity changed in another session. Reload the relevant record or current layout before retrying.',
  'history.bedConflict':
    'This bed conflicts with recorded history. Record the actual garden layout or correct its history before completing the activity.',
  'history.invalid': 'Check the event date, title, notes and historical layout.',
  'history.connection': 'Could not reach layout history. Check your connection and try again.',
};
