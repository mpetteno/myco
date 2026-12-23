/* Messages of sowing and cutting green manure, in planning and in recorded work. */

export const greenManureMessages = {
  'greenManure.profile': 'Green manure profile',
  'greenManure.sowOnly': 'Sowing only',
  'greenManure.autumn': 'Autumn green manure',
  'greenManure.spring': 'Spring green manure',
  'greenManure.sow': 'Sow green manure',
  'greenManure.cut': 'Cut green manure for mulch',
  'greenManure.seedWeight': '{mixture} · {weight} total',
  'greenManure.component': '{crop} · {weight}',
  'greenManure.sowHelp.autumn': 'Sow September–November. Choose a date when this area is free.',
  'greenManure.sowHelp.spring': 'Sow March–May when the soil is workable. Choose a date when this area is free.',
  'greenManure.manualSowing':
    'If you have no shared regional sowing window, choose a date on the calendar using the guidance on your seed packet.',
  'greenManure.cutHelp.autumn':
    'Check once spring growth resumes. Follow the mixture’s cutting guidance and cut before it sets seed.',
  'greenManure.cutHelp.spring':
    'For a fast-growing mix, start checking after six weeks. Follow the mixture’s cutting guidance and cut before it sets seed.',
  'greenManure.cutWork':
    'Cut the green manure and spread the cuttings on the soil surface. Check for regrowth. Move residue aside where the next crop’s seed needs contact with the soil.',
  'greenManure.cutWindow': 'Estimated window to check the plants · {range}',
  'greenManure.cutDate': 'Cutting date',
  'greenManure.nextCrop': 'Next crop date (optional)',
  'greenManure.nextCropConflict': 'The next crop is planned before the green manure cut.',
  'greenManure.cutDateOrder': 'Choose a cutting date on or after the sowing date.',
  'greenManure.waitForSowing':
    'Record the linked sowing before recording the cut. The cutting date must be on or after the actual sowing date.',
  'greenManure.removeCutFirst':
    'Take the linked cutting activity back to the draft, or cancel it, before removing its sowing.',
  'greenManure.layerLimit':
    'The area already has eight mulch layers. Make room for the cuttings before recording the cut.',
  'greenManure.cutUnavailable':
    'The linked green manure or sowing record has changed. Review the garden and the activities.',
  'greenManure.planAgain': 'Plan the cut again',
  'greenManure.confirmCut': 'The cover crop has stopped growing and I left the cuttings on the soil as mulch.',
  'greenManure.scheduleSowingFirst': 'Schedule or record the green manure sowing first.',
} as const;

export const italianGreenManureMessages: Record<keyof typeof greenManureMessages, string> = {
  'greenManure.profile': 'Profilo del sovescio',
  'greenManure.sowOnly': 'Solo semina',
  'greenManure.autumn': 'Sovescio autunnale',
  'greenManure.spring': 'Sovescio primaverile',
  'greenManure.sow': 'Semina del sovescio',
  'greenManure.cut': 'Sfalcio del sovescio per pacciamatura',
  'greenManure.seedWeight': '{mixture} · {weight} in totale',
  'greenManure.component': '{crop} · {weight}',
  'greenManure.sowHelp.autumn': 'Semina da settembre a novembre. Scegli una data in cui l’area è libera.',
  'greenManure.sowHelp.spring':
    'Semina da marzo a maggio quando il terreno è lavorabile. Scegli una data in cui l’area è libera.',
  'greenManure.manualSowing':
    'Se manca un periodo regionale comune, scegli una data sul calendario seguendo le indicazioni sulla confezione.',
  'greenManure.cutHelp.autumn':
    'Controlla le piante alla ripresa vegetativa. Segui le indicazioni per lo sfalcio del miscuglio e taglia prima che produca semi.',
  'greenManure.cutHelp.spring':
    'Per i miscugli a crescita rapida, inizia a controllare dopo sei settimane. Segui le indicazioni per lo sfalcio del miscuglio e taglia prima che produca semi.',
  'greenManure.cutWork':
    'Taglia il sovescio e distribuisci lo sfalcio sulla superficie del terreno. Controlla se ricresce. Scosta i residui dove i semi della prossima coltura devono toccare il terreno.',
  'greenManure.cutWindow': 'Periodo indicativo per controllare le piante · {range}',
  'greenManure.cutDate': 'Data dello sfalcio',
  'greenManure.nextCrop': 'Data della prossima coltura (facoltativa)',
  'greenManure.nextCropConflict': 'La prossima coltura è prevista prima dello sfalcio del sovescio.',
  'greenManure.cutDateOrder': 'Scegli una data di sfalcio uguale o successiva alla semina.',
  'greenManure.waitForSowing':
    'Registra la semina collegata prima dello sfalcio. La data dello sfalcio deve essere uguale o successiva alla semina effettiva.',
  'greenManure.removeCutFirst': 'Riporta nella bozza o annulla lo sfalcio collegato prima di rimuovere la semina.',
  'greenManure.layerLimit': 'L’area ha già otto strati di pacciamatura. Fai spazio allo sfalcio prima di registrarlo.',
  'greenManure.cutUnavailable':
    'Il sovescio collegato o la relativa semina sono cambiati. Controlla l’orto e le attività.',
  'greenManure.planAgain': 'Pianifica di nuovo lo sfalcio',
  'greenManure.confirmCut': 'Il sovescio ha smesso di crescere e ho lasciato lo sfalcio sul terreno come pacciamatura.',
  'greenManure.scheduleSowingFirst': 'Metti in calendario o registra prima la semina del sovescio.',
};
