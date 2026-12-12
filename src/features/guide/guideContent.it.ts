import type { englishGuide, GuideTopic } from './guideContent.en';

export const italianGuide = {
  intro: {
    description: 'Myco è uno strumento per progettare l’orto, pianificare le colture e tenere un diario dei lavori.',
    workflow: [
      'Crea o apri un orto. Controlla la disposizione in Stato attuale e i lavori nel Calendario.',
      'Usa Bozze per progettare aiuole, aree di coltivazione, pacciamatura e semine in semenzaio.',
      'Scegli Pianifica bozza per programmare i lavori e Registra esecuzione quando li completi.',
    ],
  },
  topics: {
    gardens: {
      title: 'Creare e gestire gli orti',
      summary: 'Ogni orto raccoglie la disposizione delle aiuole, le bozze, il semenzaio e lo storico dei lavori. Imposta la posizione per ottenere indicazioni regionali.',
      details: [
        'Scegli Create a garden e inserisci nome, larghezza, lunghezza e regione. La città è facoltativa. Le misure seguono una griglia di 5 cm.',
        'In Stato attuale, seleziona il nome dell’orto per aprirne un altro o crearne uno nuovo. Usa Refresh gardens per trovare gli orti appena condivisi con te.',
        'Apri Impostazioni dell’orto per rinominare l’orto, aggiornarne la posizione o condividerlo. Modifica le dimensioni in Dimensioni orto dalla bozza. Tutte le aiuole devono rimanere entro il nuovo perimetro.',
        'Il proprietario può scegliere Elimina orto nelle impostazioni. L’eliminazione è definitiva e rimuove anche bozze, registrazioni e accessi condivisi.',
      ],
      keywords: 'nuovo orto terreno rinomina misure posizione regione città elimina cancellare garden',
    },
    sharing: {
      title: 'Condividere un orto e recuperare le modifiche',
      summary: 'Il proprietario può concedere l’accesso in modifica tramite email. Myco salva automaticamente le modifiche valide e segnala eventuali conflitti se un’altra persona ha salvato una versione più recente.',
      details: [
        'Apri Impostazioni dell’orto → Condividi orto e inserisci l’indirizzo email confermato di un utente Myco già registrato. L’accesso è immediato. Il destinatario può aprire o aggiornare l’elenco degli orti per trovarlo.',
        'I collaboratori possono modificare l’orto e le bozze. Il proprietario gestisce l’elenco dei collaboratori e può revocarne l’accesso. Riapri un orto condiviso per caricare le modifiche più recenti.',
        'Se il salvataggio fallisce, scegli Riprova a salvare. Se Myco segnala una versione più recente, ricaricala e controllala prima di continuare. Se l’accesso è stato revocato, scarta le modifiche locali e ricarica l’elenco degli orti.',
        'Completa o scarta i campi incompleti se richiesto. Myco attende la fine dei salvataggi prima di cambiare orto o disconnetterti.',
      ],
      keywords: 'invita accesso permessi utente collaboratore proprietario salvataggio errore conflitto sincronizzazione sharing',
    },
    drafts: {
      title: 'Creare e gestire le bozze',
      summary: 'Una bozza con nome è una disposizione modificabile dell’orto. Usala per provare diversi impianti. Stato attuale mostra ciò che hai registrato.',
      details: [
        'Apri Bozze, scegli una bozza e seleziona Vai alla bozza. Il filtro Autore mostra inizialmente le tue bozze. Seleziona un altro autore o Tutti per trovare quelle condivise.',
        'Nuova bozza parte dallo stato registrato di oggi o da un orto vuoto. Scegli Nuova bozza da questa versione mentre esamini una disposizione specifica, oppure Duplica bozza per copiare quella attiva.',
        'Seleziona il nome della bozza attiva per tornare all’elenco. Puoi rinominarla o eliminarla, vedere le attività collegate o registrarla senza pianificazione.',
        'Myco salva le modifiche valide durante il lavoro. Le attività già pianificate e le registrazioni conservano la loro disposizione quando modifichi o elimini la bozza di origine.',
      ],
      keywords: 'versione progetto piano alternativa copia duplica salvataggio autore draft',
    },
    beds: {
      title: 'Disporre le aiuole ed esplorare il disegno',
      summary: 'Le aiuole sono i rettangoli che contengono le aree di coltivazione. Seleziona un’aiuola per modificarla in Bozze o ispezionarla nello Stato attuale.',
      details: [
        'In una bozza, scegli Aggiungi aiuola. Trascinala per spostarla o scegli Ridimensiona aiuola per mostrare le maniglie. Le aiuole seguono la griglia di 5 cm e devono rimanere entro l’orto senza sovrapporsi.',
        'Apri Modifica aiuola. In Impostazioni puoi immettere nome, dimensioni e posizione. In Altre azioni dell’aiuola puoi copiarla o eliminarla. Deselezionala per usare Incolla aiuola.',
        'Usa la rotella o due dita per lo zoom e attiva Sposta per spostare la vista. Usa Inquadra selezione o Inquadra area per ingrandire un elemento, oppure Inquadra orto o Inquadra aiuola per tornare alla vista completa. Le misure seguono gli assi originali anche se la vista ruota.',
        'Riepilogo mostra il numero di aiuole, la loro superficie e il totale delle piante. Il riepilogo dell’aiuola mostra anche misure delle aree, file, quantità di seme, pacciamatura e consociazioni. I totali seguono la disposizione visualizzata.',
        'In Stato attuale, scegli Esamina aiuola e seleziona un’area per consultarne coltivazione e pacciamatura. Sul computer, puoi aprire un’aiuola o inquadrare un’area con un doppio clic.',
      ],
      keywords: 'disegno mappa griglia sposta ridimensiona ruota zoom allineamento superficie distanza riepilogo canvas',
    },
    areas: {
      title: 'Modificare le aree di coltivazione',
      summary: 'Dividi un’aiuola in aree con un metodo di impianto e una pacciamatura facoltativa. L’anteprima mostra come si dispongono nello spazio disponibile.',
      details: [
        'Apri un’aiuola in Bozze e scegli Aggiungi area. Imposta la finalità e il metodo di impianto, poi seleziona l’area nel disegno per riaprire i suoi controlli.',
        'Trascina un’area per spostarla o usa Ridimensiona area e le maniglie. In Posizione e dimensioni dell’area puoi inserire valori precisi a partire dall’angolo originale in alto a sinistra dell’aiuola.',
        'Dividi l’area selezionata la separa in due se entrambe le parti entrano nell’aiuola. Usa Rimuovi l’area selezionata per eliminarne una o Svuota il piano delle aree per eliminarle tutte con la relativa pacciamatura. Puoi annullare finché l’editor rimane aperto.',
        'Il ridimensionamento può adattare le aree vicine. Si ferma se la disposizione uscirebbe dall’aiuola o non lascerebbe spazio sufficiente per lo schema di impianto e le distanze minime.',
      ],
      keywords: 'rettangolo settore ridimensionare dividere coordinate rimuovere svuota area',
    },
    rows: {
      title: 'Coltivare in file e alternare le colture',
      summary: 'Usa Coltivazione in file per disporre le singole piante. Puoi scegliere una sola coltura, alternare file intere o alternare le piante nella stessa fila.',
      details: [
        'Seleziona Coltura da raccolta, scegli una coltura ed eventualmente una varietà, poi imposta direzione e distanze. Le nuove aree partono con due file. Svuota Numero di file per calcolare quante file entrano con la distanza scelta.',
        'In Schema, scegli Coltura singola, File alternate o Piante alternate nelle file. Ordina le colture nella sequenza. Tra una fila e l’altra puoi ripetere, sfalsare o invertire la sequenza. Per blocchi di colture distinti, usa aree separate.',
        'Distanze dai bordi imposta lo spazio minimo tra i bordi dell’area e il centro delle piante. Myco distribuisce le file sulla griglia e può ridurre la distanza desiderata per mantenere il numero di file e i margini. Gli avvisi rossi indicano distanze ridotte.',
        'Controlla distanze effettive e quantità nell’anteprima e nel riepilogo dell’aiuola. Ripristina singole impostazioni ai valori salvati o aggiorna i riferimenti per usare le indicazioni attuali del catalogo.',
      ],
      keywords: 'distanza sesto impianto margini bordi consociazione misto cultivar varietà spaziatura interfilare rows',
    },
    broadcast: {
      title: 'Semina a spaglio e sovescio',
      summary: 'Usa Semina a spaglio per calcolare il peso dei semi da distribuire su un’area. Scegli una coltura da raccolta o un miscuglio per il sovescio.',
      details: [
        'Per una Coltura da raccolta, imposta Semina a spaglio nel Metodo di impianto e scegli una coltura con una varietà facoltativa. Per il Sovescio, scegli un miscuglio. Inserisci la Densità di semina in g/m² per calcolare il peso totale e quello di ogni componente.',
        'In Pianifica bozza, scegli Solo semina, Sovescio autunnale o Sovescio primaverile. Gli ultimi due profili pianificano insieme semina e sfalcio e suggeriscono un periodo per controllare le piante.',
        'Registra la semina prima dello sfalcio collegato. Registra lo sfalcio quando il sovescio ha smesso di crescere e hai distribuito il materiale sul terreno. Lo Stato attuale riflette la fine della coltura viva e il nuovo strato di pacciamatura.',
        'Rimuovi dalla pianificazione o annulla lo sfalcio collegato prima di rimuovere la semina.',
      ],
      keywords: 'concime verde coltura di copertura semente miscela grammi taglio sfalcio green manure broadcast',
    },
    mulch: {
      title: 'Aggiungere strati di pacciamatura',
      summary: 'Aggiungi materiali a un’area per pianificare la copertura del terreno. Gli strati seguono gli spostamenti e le dimensioni dell’area.',
      details: [
        'Seleziona un’area e scegli Aggiungi strato di pacciamatura. Scegli il materiale e ordina fino a otto strati dal basso verso l’alto. Rimuovi l’ultimo strato per lasciare l’area senza pacciamatura.',
        'Myco lascia scoperto un raggio di 5 cm attorno a ogni pianta in fila. In superficie è visibile lo strato più alto.',
        'I materiali organici e sintetici si trovano in Catalogo → Pacciamatura. Per la pacciamatura viva puoi usare le colture e le varietà abilitate. Lo strato registra la copertura senza aggiungere posizioni per le piante o pianificare lavori.',
      ],
      keywords: 'paglia compost foglie corteccia telo copertura suolo organica sintetica viva materiale mulch',
    },
    seedbed: {
      title: 'Seminare e trapiantare dal semenzaio',
      summary: 'Nel Semenzaio della bozza puoi pianificare le semine per le aree dell’orto e le piantine extra. In Stato attuale → Semenzaio puoi vedere quante ne restano dopo i lavori registrati.',
      details: [
        'In un’area di coltivazione in file, scegli Semina in semenzaio per la coltura o la varietà. Il numero di piante previsto contribuisce al Semenzaio nella bozza.',
        'In Semenzaio, scegli Aggiungi semina manuale per seminare senza una destinazione oppure aggiungi semi di riserva a una semina collegata. Aree dell’orto mostra quante piante sono previste per ciascuna destinazione.',
        'Usa Pianifica bozza per programmare semine e trapianti. Se ci sono più semine disponibili, scegli quella da cui prelevare le piantine. Se hai già le piantine, puoi rimuovere la semina dalla pianificazione e tenere la coltura per il trapianto.',
        'In Registra esecuzione, inserisci le quantità effettivamente seminate o trapiantate. Registra perdite o scarti al momento del trapianto oppure scegli Registra perdita o scarto nel semenzaio registrato alla data interessata.',
      ],
      keywords: 'vivaio piantine germinazione vassoio riserva scorta disponibilità bilancio seedbed transplant',
    },
    advice: {
      title: 'Consultare i consigli su colture e date',
      summary: 'I consigli combinano il calendario regionale, i riferimenti del catalogo e lo storico registrato. Usali per confrontare le colture e scegliere quando lavorare.',
      details: [
        'In una bozza, apri Consigli per vedere i prossimi lavori e le idee per le colture. In un’aiuola, seleziona un’area e apri Consigli per confrontare proposte, motivazioni, cronologia del terreno e cure. Puoi sostituire una coltura con una di quelle proposte se rispetta la disposizione dell’area.',
        'Cambia la data dei consigli per pianificare in anticipo. La rotazione usa le colture registrate sullo stesso terreno. Nei periodi senza registrazioni, la rotazione precedente è sconosciuta.',
        'Il browser calcola le idee per le colture a partire dalla bozza corrente, dai riferimenti e dallo storico caricati. Le proposte e la data dei consigli sono temporanee. Quando applichi una proposta, la modifica alla bozza viene salvata automaticamente.',
        'Pianifica bozza mostra i prossimi periodi regionali utili e i tempi di crescita in semenzaio, se disponibili. Se manca un periodo comune, controlla le date per ciascuna coltura e scegli manualmente.',
        'Se sono disponibili dati lunari, il calendario evidenzia i giorni che corrispondono alla Preferenza lunare della coltura o della varietà. Puoi scegliere un’altra data in base al meteo, al terreno, alla maturità e alle piantine disponibili.',
      ],
      keywords: 'suggerimenti raccomandazioni consociazione rotazione sole irrigazione concime profondità luna fase lunare advice',
    },
    activities: {
      title: 'Pianificare e registrare le attività',
      summary: 'Programma il lavoro partendo da una bozza e registralo quando l’hai svolto. Ogni attività pianificata conserva la disposizione che hai confermato.',
      details: [
        'Scegli Pianifica bozza per rivedere il lavoro suggerito e aggiungere attività per l’intero orto, un’aiuola o un’area. Assegna una data a ogni attività e rivedi il riepilogo e la lista delle operazioni.',
        'Usa Salva modifiche alla bozza per conservare in questo browser le attività ancora da programmare. Usa Pianifica attività per aggiungere al calendario i lavori confermati.',
        'Apri un’attività nel Calendario per cambiare data, note o lista delle operazioni, oppure per annullarla. Per cambiare la disposizione che applicherà, torna in Pianifica bozza, scegli Rimuovi dalla pianificazione, poi rivedi l’attività e pianificala di nuovo.',
        'Spunta le operazioni per salvare i progressi. Una volta finito il lavoro, scegli Registra esecuzione, controlla data e quantità effettive se richieste, poi conferma. Cura e raccolta registrano il lavoro svolto. Disposizione, impianto e pacciamatura applicano la modifica pianificata per ciascuna attività.',
        'Per un’attività più vecchia senza una disposizione salvata usa Collega bozza all’attività prima di registrarla. Dall’elenco delle bozze puoi registrare un’intera bozza senza pianificazione.',
      ],
      keywords: 'lavori calendario promemoria programma completamento lista checklist data irrigazione raccolta scadenze task',
    },
    calendar: {
      title: 'Consultare il calendario e i periodi di raccolta',
      summary: 'Il Calendario mostra il lavoro per data e permette di visitare l’orto nel tempo. Le indicazioni stagionali mostrano i periodi di coltivazione che si ripetono ogni anno nella regione.',
      details: [
        'In Stato attuale, apri il Calendario, scegli una data o mostra la griglia mensile. Seleziona una voce per esaminare la versione pianificata o registrata. Il calendario di un’aiuola include anche i lavori per tutto l’orto.',
        'Scegli Apri il calendario completo o Menu → Calendario. In Work puoi filtrare per orto, aiuola, stato o attività. Oggi torna alla data corrente. In stagione di raccolta indica quali colture controllare per verificare la maturità.',
        'In Seasonal guidance, passa dalla vista mensile a quella annuale e filtra per coltura, varietà o attività. In this garden limita l’elenco alle colture dell’orto. Se la tua regione non è coperta, scegli un calendario di riferimento disponibile.',
        'Chi possiede l’orto può salvare un’iscrizione di sola lettura tramite Sincronizzazione calendario. Il calendario condiviso mostra le attività salvate. Google Calendar e Apple Calendar aggiornano le proprie copie secondo i loro tempi.',
      ],
      keywords: 'agenda eventi mese anno planning periodo maturazione raccolta calendario stagionale ripeness work',
    },
    history: {
      title: 'Esaminare e correggere lo storico',
      summary: 'Stato attuale mostra l’ultima disposizione completata alla data selezionata. Il pannello Cronologia in Bozze ti permette di confrontarla con il progetto.',
      details: [
        'Usa il Calendario per navigare per data e aprire una disposizione pianificata o registrata. Lo Stato attuale cambia quando registri il lavoro svolto. Usa Oggi per tornare all’ultimo stato registrato.',
        'In Bozze, apri Cronologia per vedere colture, pacciamatura e lavori registrati. Seleziona un’aiuola per controllare il terreno che occupa o passa al Semenzaio per consultarne le attività recenti e le quantità disponibili.',
        'Scegli Correggi registrazione su una disposizione registrata, modifica i dati e scegli Salva correzione. Si aggiorna soltanto la registrazione selezionata. Annulla correzione ti riporta al lavoro precedente.',
        'Elimina registrazione rimuove la disposizione selezionata dopo la conferma. L’attività collegata rimane completata.',
      ],
      keywords: 'cronologia passato rettifica correggere stato reale eventi elimina storico history',
    },
    catalogue: {
      title: 'Consultare e gestire il catalogo',
      summary: 'Il Catalogo è condiviso tra gli orti. Le sezioni Piante e Pacciamatura raccolgono i riferimenti usati nei piani e nei consigli. Gli amministratori del catalogo possono gestire le voci.',
      details: [
        'Apri Menu → Catalogo. Cerca famiglie, colture, varietà, miscugli o materiali da pacciamatura. Segui i collegamenti alle voci correlate o usa Precedente e Successivo per scorrere l’elenco.',
        'Le schede delle colture riportano le distanze e possono includere cure, profondità di impianto, consociazioni, rotazioni, periodi stagionali e preferenze lunari. Le colture possono riprendere le distanze della famiglia e le varietà le impostazioni della coltura.',
        'Gli amministratori usano le azioni disponibili per aggiungere, modificare o rimuovere le voci. I collegamenti ad altre voci possono impedirne la rimozione. Dopo aver salvato l’originale, usa il globo accanto a un campo per gestirne il testo in inglese e in italiano.',
        'Le disposizioni e le registrazioni conservano i riferimenti acquisiti al salvataggio. Per usare i riferimenti più recenti in una bozza, aggiorna i riferimenti nell’editor dell’area.',
      ],
      keywords: 'catalogue scheda botanica specie varietà cultivar famiglia miscuglio amministratore traduzioni riferimenti',
    },
    preferences: {
      title: 'Account, lingua e scorciatoie',
      summary: 'Apri Menu → Account per gestire la sessione e la lingua dell’interfaccia. Il pulsante del tema cambia l’aspetto su questo dispositivo.',
      details: [
        'Accedi con email e password, oppure scegli Create an account e segui le istruzioni per la conferma dell’indirizzo, se richiesta. Apri Account per vedere quale indirizzo stai usando o per uscire.',
        'In Lingua dell’interfaccia, scegli English, Italiano o Usa la lingua del browser. La scelta vale per il tuo account. Il tema chiaro o scuro segue il dispositivo finché non ne scegli uno.',
        'Usa Ctrl/Cmd+Z per annullare e Ctrl/Cmd+Maiusc+Z o Ctrl+Y per ripetere. Gli editor dell’orto e dell’aiuola conservano fino a 20 modifiche ciascuno finché rimangono aperti. Una nuova modifica azzera le azioni da ripetere.',
        'Con il disegno attivo, usa le frecce per selezionare, Invio per aprire ed Esc per deselezionare. Usa Ctrl/Cmd+C e Ctrl/Cmd+V per copiare e incollare aiuole o aree. Puoi incollare un’area in un’altra aiuola dello stesso orto se c’è spazio. Canc o Backspace elimina l’aiuola selezionata nell’editor dell’orto.',
      ],
      keywords: 'accesso registrazione login logout preferenze interfaccia inglese italiano tema chiaro scuro tastiera annulla ripeti copia incolla',
    },
  } satisfies Record<keyof typeof englishGuide.topics, GuideTopic>,
};
