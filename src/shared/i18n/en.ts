/*
 * The English catalogue: every message of the interface by key, spread from the files in
 * messages/ plus the messages written here, whose Italian is in catalogueMessages.ts,
 * editorMessages.ts and uiMessages.ts. Its keys are the type of a message key, and a key is
 * defined once. See docs/localization.md, "Fixed frontend messages".
 */

import { translationMessages } from './messages/catalogueMessages';
import { catalogueTransferMessages } from './messages/catalogueTransferMessages';
import { composterMessages } from './messages/composterMessages';
import { editorMessages } from './messages/editorMessages';
import { gardenWorkspaceMessages } from './messages/gardenWorkspaceMessages';
import { greenManureMessages } from './messages/greenManureMessages';
import { groundMessages } from './messages/groundMessages';
import { guideMessages } from './messages/guideMessages';
import { languageMessages } from './messages/languageMessages';
import { mulchMessages } from './messages/mulchMessages';
import { noteMessages } from './messages/noteMessages';
import { phoneMessages } from './messages/phoneMessages';
import { planningMessages } from './messages/planningMessages';
import { plantingValidationMessages } from './messages/plantingValidationMessages';
import { plantOutcomeMessages } from './messages/plantOutcomeMessages';
import { referenceMessages } from './messages/referenceMessages';
import { seedbedMessages } from './messages/seedbedMessages';
import { suggestionMessages } from './messages/suggestionMessages';
import { taskWorkMessages } from './messages/taskWorkMessages';
import { timelineMessages } from './messages/timelineMessages';
import { calendarSyncMessages, uiMessages } from './messages/uiMessages';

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
  'location.calendarFailed': 'Could not load calendar guidance. Try again.',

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
  'catalogue.inherited': 'Inherited',
  'catalogue.caution': 'Caution',
  'catalogue.cultivarOptional': 'Cultivar (optional)',
  'catalogue.unspecifiedCultivar': 'Unspecified cultivar',
  'catalogue.title': 'Catalogue',
  'catalogue.seedMixtures': 'Seed mixtures',
  'catalogue.backToGardens': 'Back to gardens',
  'catalogue.description': 'Browse plants, growing guidance and mulch materials.',
  'catalogue.plants': 'Plants',
  'catalogue.families': 'Families',
  'catalogue.crops': 'Crops',
  'catalogue.companions': 'Companions',
  'catalogue.mulch': 'Mulch',
  'catalogue.materials': 'Mulch materials',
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
  'catalogue.category': 'Mulch category',
  'catalogue.unclassified': 'Unclassified',
  'catalogue.choosePlant': 'Choose an eligible crop or cultivar',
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
