/*
 * The text of the Help screen in Italian. The compiler requires the same topics as
 * guideContent.en.ts. See docs/localization.md, "Fixed frontend messages".
 */

import type { englishGuide, GuideTopic } from './guideContent.en';

export const italianGuide = {
  intro: {
    description: 'Myco è uno strumento per progettare l’orto, pianificare le colture e tenere un diario dei lavori.',
    workflow: [
      'Crea o apri un orto. Controlla la disposizione in Stato attuale e i lavori nel Calendario.',
      'Usa Bozze per progettare prode, aree di coltivazione, pacciamatura e semine in semenzaio.',
      'Scegli Pianifica bozza per mettere i lavori in calendario e Registra esecuzione quando li completi.',
    ],
  },
  topics: {
    gardens: {
      title: 'Creare e gestire gli orti',
      summary:
        'Ogni orto raccoglie la disposizione delle prode, le bozze, il semenzaio e la cronologia dei lavori. Imposta la posizione per ottenere indicazioni regionali.',
      details: [
        'Scegli Crea un orto e inserisci nome, larghezza, lunghezza e regione. La città è facoltativa. Le misure seguono una griglia di 5 cm.',
        'In Stato attuale, seleziona il nome dell’orto per aprirne un altro o crearne uno nuovo. Usa Aggiorna gli orti per trovare gli orti appena condivisi con te e Ricarica questo orto per vedere le modifiche degli altri in quello aperto.',
        'Il proprietario apre Impostazioni dell’orto per rinominare l’orto, aggiornarne la posizione o condividerlo. Modifica le dimensioni in Dimensioni orto dalla bozza. Tutte le prode devono rimanere entro il nuovo perimetro.',
        'Il proprietario può scegliere Elimina orto nelle impostazioni. L’eliminazione è definitiva, vale per tutti quelli con cui l’orto è condiviso e comprende bozze, lavori, note e foto.',
        'Per trasferire un orto o tenerne una copia, scegli Impostazioni dell’orto → Esporta orto. Viene scaricato un solo file con bozze, lavori, semenzaio, note e foto. Nell’elenco degli orti, Importa un orto crea da quel file un nuovo orto di tua proprietà. Gli orti già presenti non cambiano mai.',
        'Il file non comprende le persone con cui l’orto è condiviso né il link del calendario. Se l’importazione elenca colture assenti da questo catalogo, l’orto si apre comunque, ma senza consigli né note di cura per quelle voci.',
      ],
      keywords:
        'nuovo orto terreno rinomina misure posizione regione città elimina cancellare esporta importa file copia trasferire garden',
    },
    phone: {
      title: 'Orientarsi nell’app sul telefono',
      summary:
        'La Panoramica mostra l’ultimo stato registrato dell’orto, con le prode, le compostiere e i lavori completati di recente.',
      details: [
        'Scegli Vedi mappa dell’orto o Semenzaio per consultare lo stato registrato. Apri una proda dall’elenco per vedere le sue aree oppure scegli Vedi mappa della proda per aprire il disegno.',
        'Apri Attività per vedere i lavori in ritardo, quelli di oggi e quelli in arrivo. Passa a Completate per rivedere quelli svolti. Apri un’attività pianificata per leggere le istruzioni, vedere l’anteprima o registrarne l’esecuzione.',
        'Usa Note per aprire il taccuino. Le Bozze e le Impostazioni dell’orto sono nella Panoramica. Il calendario completo è in Menu → Calendario.',
        'Per aprire Myco come un’app, aggiungilo alla schermata Home dal pulsante Condividi o dal menu del browser. Si apre poi a tutto schermo dalla sua icona. Su iPhone, la prima volta accedi di nuovo.',
      ],
      keywords:
        'telefono cellulare panoramica riepilogo mappa schede bozze impostazioni agenda mobile schermata home installa app icona',
    },
    sharing: {
      title: 'Condividere un orto e recuperare le modifiche',
      summary:
        'Il proprietario può concedere l’accesso in modifica tramite email. Myco salva automaticamente le modifiche valide e segnala eventuali conflitti se un’altra persona ha salvato una versione più recente.',
      details: [
        'Apri Impostazioni dell’orto → Condividi orto e inserisci l’indirizzo email confermato di un utente Myco già registrato. L’accesso è immediato. Il destinatario può aprire o aggiornare l’elenco degli orti per trovarlo.',
        'I collaboratori possono modificare le bozze dell’orto, registrarne i lavori ed esportarlo. Il proprietario rinomina l’orto, ne cambia la posizione, gestisce l’elenco dei collaboratori e può revocarne l’accesso. Per caricare le modifiche più recenti degli altri, apri l’elenco degli orti e scegli Ricarica questo orto.',
        'Per smettere di modificare un orto condiviso con te, scegli Impostazioni dell’orto → Lascia orto. L’orto esce dal tuo elenco; le bozze che hai creato restano nell’orto e il proprietario può condividerlo di nuovo con te.',
        'Se il salvataggio fallisce, scegli Riprova a salvare. Se Myco segnala una versione più recente, ricaricala e controllala prima di continuare. Se l’accesso è stato revocato, scarta le modifiche locali e ricarica l’elenco degli orti.',
        'Completa o scarta i campi incompleti se richiesto. Myco attende la fine dei salvataggi prima di cambiare orto o disconnetterti.',
      ],
      keywords:
        'invita accesso permessi utente collaboratore proprietario salvataggio errore conflitto sincronizzazione sharing',
    },
    drafts: {
      title: 'Creare e gestire le bozze',
      summary:
        'Una bozza con nome è una disposizione modificabile dell’orto. Usala per provare diversi impianti. Stato attuale mostra ciò che hai registrato.',
      details: [
        'Apri Bozze, scegli una bozza e seleziona Vai alla bozza. Il filtro Autore mostra inizialmente le tue bozze. Seleziona un altro autore o Tutti per trovare quelle condivise. Gli autori compaiono con l’email del loro account; chi ha lasciato l’orto compare come Ex membro.',
        'Nuova bozza parte dallo stato registrato di oggi o da un orto vuoto. Scegli Nuova bozza da questa versione mentre esamini una disposizione specifica, oppure Duplica bozza per copiare quella attiva.',
        'Seleziona il nome della bozza attiva per tornare all’elenco. Puoi rinominarla o eliminarla, vedere le attività collegate o registrarla senza pianificazione.',
        'Dopo aver registrato almeno un lavoro e concluso le attività in sospeso, scegli Chiudi bozza. Usa Riapri bozza in Bozze chiuse per riprendere il lavoro.',
        'Myco salva le modifiche valide durante il lavoro. Le attività già pianificate e le registrazioni conservano la loro disposizione quando modifichi o elimini la bozza di origine.',
      ],
      keywords: 'versione progetto piano alternativa copia duplica salvataggio autore draft',
    },
    beds: {
      title: 'Disporre le prode ed esplorare il disegno',
      summary:
        'Le prode sono i rettangoli che contengono le aree di coltivazione. Seleziona una proda per modificarla in Bozze o ispezionarla nello Stato attuale.',
      details: [
        'In una bozza, scegli Aggiungi proda. Trascinala per spostarla o scegli Ridimensiona proda per mostrare le maniglie. Le prode seguono la griglia di 5 cm e devono rimanere entro l’orto senza sovrapporsi.',
        'Apri Modifica proda. In Impostazioni puoi immettere nome, dimensioni e posizione. In Altre azioni della proda puoi copiarla o eliminarla. Deselezionala per usare Incolla proda.',
        'Scorri con due dita o con la rotella per muovere la vista. Per lo zoom pizzica, oppure tieni premuto Ctrl o Cmd e gira la rotella. Con Sposta vista puoi trascinare la vista. Usa Inquadra selezione o Inquadra area per ingrandire un elemento, oppure Inquadra orto o Inquadra proda per tornare alla vista completa. Le misure seguono gli assi originali anche se la vista ruota.',
        'Ogni area mostra la coltura piantata e, se c’è spazio, la varietà. Se l’area è piccola il nome è abbreviato: ingrandisci per leggerlo intero. Nel disegno della proda, un’area troppo stretta mostra il suo numero.',
        'Dalla tastiera, sul disegno, Maiusc e le frecce muovono la vista, + e - cambiano lo zoom e, in una bozza, Alt e le frecce spostano di 5 cm la proda selezionata.',
        'Riepilogo mostra il numero di prode, la loro superficie e il totale delle piante. Il riepilogo della proda mostra anche misure delle aree, file, quantità di seme, pacciamatura e consociazioni. I totali seguono la disposizione visualizzata.',
        'In Stato attuale, scegli Esamina proda e seleziona un’area per consultarne coltivazione e pacciamatura. Sul computer, puoi aprire una proda o inquadrare un’area con un doppio clic.',
        'Per rinominare una proda, selezionala in una bozza e scegli Rinomina proda accanto alla mappa. In Stato attuale, Rinomina proda è nel riepilogo della proda, o nella sua schermata se la apri dalla Panoramica sul telefono. Una proda non ancora registrata cambia nome solo in quella bozza. Per una proda registrata, il nuovo nome sostituisce il vecchio nei giorni precedenti, nelle bozze e nei lavori pianificati, e non viene registrata alcuna attività.',
      ],
      keywords:
        'disegno mappa griglia sposta ridimensiona ruota zoom allineamento superficie distanza riepilogo canvas',
    },
    areas: {
      title: 'Modificare le aree di coltivazione',
      summary:
        'Dividi una proda in aree con un metodo di impianto e una pacciamatura facoltativa. L’anteprima mostra come si dispongono nello spazio disponibile.',
      details: [
        'Apri una proda in Bozze e scegli Aggiungi area. Imposta la finalità e il metodo di impianto, poi seleziona l’area nel disegno per riaprire i suoi controlli.',
        'Trascina un’area per spostarla o usa Ridimensiona area e le maniglie. In Posizione e dimensioni dell’area puoi inserire valori precisi a partire dall’angolo originale in alto a sinistra della proda.',
        'Dividi l’area selezionata la separa in due se entrambe le parti entrano nella proda. Usa Rimuovi l’area selezionata per eliminarne una o Elimina tutte le aree, nel Riepilogo della proda, per eliminarle tutte con la relativa pacciamatura, dopo una conferma. Puoi annullare finché l’editor rimane aperto.',
        'Il ridimensionamento può adattare le aree vicine. Si ferma se la disposizione uscirebbe dalla proda o non lascerebbe spazio sufficiente per lo schema di impianto e le distanze minime.',
      ],
      keywords: 'rettangolo settore ridimensionare dividere coordinate rimuovere svuota area',
    },
    rows: {
      title: 'Coltivare in file e alternare le colture',
      summary:
        'Usa Coltivazione in file per disporre le singole piante. Puoi scegliere una sola coltura, alternare file intere o alternare le piante nella stessa fila.',
      details: [
        'Seleziona Coltura da raccolta, scegli una coltura ed eventualmente una varietà, poi imposta direzione e distanze. Le nuove aree partono con due file. Svuota Numero di file per calcolare quante file entrano con la distanza scelta.',
        'In Schema, scegli Coltura singola, File alternate o Piante alternate nelle file. Ordina le colture nella sequenza. Tra una fila e l’altra puoi ripetere, sfalsare o invertire la sequenza. Per blocchi di colture distinti, usa aree separate.',
        'Distanze dai bordi imposta lo spazio tra i bordi dell’area e le piante più esterne. Myco distribuisce le altre piante e le file in modo uniforme tra queste, sulla griglia, quindi possono stare più lontane di quanto scelto; se chiedi più file di quante ne entrano alla distanza scelta, le avvicina. Gli avvisi rossi indicano distanze ridotte.',
        'Controlla distanze effettive e quantità nell’anteprima e nel riepilogo della proda. Ripristina singole impostazioni ai valori salvati.',
      ],
      keywords:
        'distanza sesto impianto margini bordi consociazione misto cultivar varietà spaziatura interfilare rows',
    },
    broadcast: {
      title: 'Semina a spaglio e sovescio',
      summary:
        'Usa Semina a spaglio per calcolare il peso dei semi da distribuire su un’area. Scegli una coltura da raccolta o un miscuglio per il sovescio.',
      details: [
        'Per una Coltura da raccolta, imposta Semina a spaglio nel Metodo di impianto e scegli una coltura con una varietà facoltativa. Per il Sovescio, scegli un miscuglio. Inserisci la Densità di semina in g/m² per calcolare il peso totale e quello di ogni componente.',
        'In Pianifica bozza, scegli Solo semina, Sovescio autunnale o Sovescio primaverile. Gli ultimi due profili pianificano insieme semina e sfalcio e suggeriscono un periodo per controllare le piante.',
        'Registra la semina prima dello sfalcio collegato. Registra lo sfalcio quando il sovescio ha smesso di crescere e hai distribuito il materiale sul terreno. Lo Stato attuale riflette la fine della coltura viva e il nuovo strato di pacciamatura.',
        'Riporta nella bozza o annulla lo sfalcio collegato prima di rimuovere la semina.',
      ],
      keywords: 'concime verde coltura di copertura semente miscela grammi taglio sfalcio green manure broadcast',
    },
    mulch: {
      title: 'Aggiungere strati di pacciamatura',
      summary:
        'Aggiungi materiali a un’area per pianificare la copertura del terreno. Gli strati seguono gli spostamenti e le dimensioni dell’area.',
      details: [
        'Seleziona un’area e scegli Aggiungi strato di pacciamatura. Scegli il materiale e ordina fino a otto strati dal basso verso l’alto. Rimuovi l’ultimo strato per lasciare l’area senza pacciamatura.',
        'Myco lascia scoperto un raggio di 5 cm attorno a ogni pianta in fila. In superficie è visibile lo strato più alto.',
        'Controlla la quantità stimata per lo strato. Per i materiali sfusi, lo spessore serve a stimare i litri. I teli si misurano in metri quadrati. I riepiloghi della proda e dell’orto mostrano i totali per materiale.',
        'I materiali organici e sintetici si trovano in Catalogo → Pacciamatura. Per la pacciamatura viva puoi usare le colture e le varietà abilitate. Lo strato registra la copertura senza aggiungere posizioni per le piante o pianificare lavori.',
      ],
      keywords: 'paglia compost foglie corteccia telo copertura suolo organica sintetica viva materiale mulch',
    },
    seedbed: {
      title: 'Seminare e trapiantare dal semenzaio',
      summary:
        'In Pianifica bozza, usa Pianificazione del semenzaio per programmare le semine. In Stato attuale → Semenzaio puoi vedere quante piantine restano dopo i lavori registrati.',
      details: [
        'In Pianifica bozza, scegli Trapianto per l’area in file. Scegli ogni data nella stessa scheda, seleziona le posizioni e indica quante piantine vengono dal semenzaio. Per scegliere molte piante insieme, usa Seleziona un intervallo, poi premi la prima pianta e l’ultima.',
        'Usa Pianifica la semina se devi ancora seminare. In Pianificazione del semenzaio puoi aggiungere semine senza destinazione o semi di riserva.',
        'Scegli una semina esistente per collegare più trapianti allo stesso lotto. Se il catalogo riporta una stima di sopravvivenza, controlla quanti semi in più vengono suggeriti prima di mettere in calendario una nuova semina.',
        'In Registra esecuzione, conferma le posizioni trapiantate e quante piantine sono venute dal semenzaio. Per altre rettifiche, usa Registra perdite o scarti in Stato attuale → Semenzaio.',
      ],
      keywords: 'vivaio piantine germinazione vassoio riserva scorta disponibilità bilancio seedbed transplant',
    },
    advice: {
      title: 'Consultare i consigli su colture e date',
      summary:
        'I consigli combinano il calendario regionale, i riferimenti del catalogo e la cronologia registrata. Usali per confrontare le colture e scegliere quando lavorare.',
      details: [
        'In una bozza, apri Consigli per vedere i prossimi lavori e le idee per le colture. In una proda, seleziona un’area e apri Consigli per confrontare proposte, motivazioni, cronologia del terreno e cure. Puoi sostituire una coltura con una di quelle proposte se rispetta la disposizione dell’area.',
        'Cambia la data dei consigli per pianificare in anticipo. La rotazione usa le colture registrate sullo stesso terreno. Nei periodi senza registrazioni, la rotazione precedente è sconosciuta.',
        'Il browser calcola le idee per le colture a partire dalla bozza corrente, dai riferimenti e dalla cronologia caricati. Le proposte e la data dei consigli sono temporanee. Quando applichi una proposta, la modifica alla bozza viene salvata automaticamente.',
        'Pianifica bozza mostra i prossimi periodi regionali utili e i tempi di crescita in semenzaio, se disponibili. Se manca un periodo comune, controlla le date per ciascuna coltura e scegli manualmente.',
        'Se sono disponibili dati lunari, il calendario evidenzia i giorni che corrispondono alla Preferenza lunare della coltura o della varietà. Puoi scegliere un’altra data in base al meteo, al terreno, alla maturità e alle piantine disponibili.',
      ],
      keywords:
        'suggerimenti raccomandazioni consociazione rotazione sole irrigazione concime profondità luna fase lunare advice',
    },
    activities: {
      title: 'Pianificare e registrare le attività',
      summary:
        'Metti in calendario il lavoro partendo da una bozza e registralo quando l’hai svolto. Ogni attività pianificata conserva la disposizione che hai confermato.',
      details: [
        'Scegli Pianifica bozza per rivedere il lavoro suggerito e aggiungere attività per l’intero orto, una proda o un’area. Assegna una data a ogni attività e rivedi il riepilogo e la lista delle operazioni. Usa le date suggerite assegna la data suggerita alle attività che non ne hanno ancora una; Annulla toglie le date aggiunte.',
        'Usa Salva modifiche alla bozza per salvare con la bozza, per tutti i membri dell’orto, le attività non ancora in calendario. Usa Metti tutto in calendario per aggiungere al calendario i lavori confermati.',
        'Apri un’attività nel Calendario per cambiare data, note o lista delle operazioni, oppure per annullarla. Per cambiare la disposizione che applicherà, torna in Pianifica bozza, scegli Riporta nella bozza, poi rivedi l’attività e mettila di nuovo in calendario.',
        'Spunta le operazioni per salvare i progressi. Una volta finito il lavoro, scegli Registra esecuzione, nell’attività o sulla sua scheda nel calendario completo se è per oggi o in ritardo, controlla data e quantità effettive se richieste, poi conferma. Cura e raccolta registrano il lavoro svolto. Disposizione, impianto e pacciamatura applicano la modifica pianificata per ciascuna attività.',
        'Dall’elenco delle bozze puoi registrare un’intera bozza senza pianificazione.',
        'Scatta o scegli fino a tre foto nel modulo con cui registri il lavoro, raccolte e perdite comprese. Per aggiungerle dopo, scegli Aggiungi foto sull’attività svolta nel Calendario; con Modifica foto ne aggiungi altre o le togli.',
      ],
      keywords:
        'lavori calendario promemoria programma completamento lista checklist data irrigazione raccolta scadenze task foto immagine fotocamera',
    },
    preparation: {
      title: 'Pianificare la preparazione del terreno',
      summary:
        'Il terreno si prepara con i Lavori di preparazione che creano una proda o ne cambiano le aree. Aprili in Pianifica bozza per controllare i tempi, la cronologia del terreno e l’eventuale apporto consigliato.',
      details: [
        'Non c’è un’attività di preparazione a parte, e la data dei Lavori di preparazione vale per le aree che cambiano. Myco propone date da 10 a 15 giorni prima del primo trapianto con piante assegnate in quelle aree o, se non ci sono trapianti, della prima semina diretta con una data.',
        'Controlla l’apporto consigliato e la quantità stimata per la proda o l’area. Usa Applica il consiglio per aggiungere una voce modificabile alla checklist, oppure apri Pianifica un prodotto manualmente per scegliere una categoria e inserire la quantità.',
      ],
      keywords: 'terreno proda preparazione lavori ammendante apporto compost letame concime dose checklist',
    },
    calendar: {
      title: 'Consultare il calendario e i periodi di raccolta',
      summary:
        'Il Calendario mostra il lavoro per data e permette di visitare l’orto nel tempo. Le indicazioni stagionali mostrano i periodi di coltivazione che si ripetono ogni anno nella regione.',
      details: [
        'In Stato attuale, apri il Calendario e scegli una data nel campo o nel mese. Seleziona una voce per esaminare la versione pianificata o registrata. Il calendario di una proda include anche i lavori per tutto l’orto.',
        'Scegli Apri il calendario completo o Menu → Calendario. In Attività puoi filtrare per orto, proda, stato o attività. Usa Tutte le date, consulta il mese o scegli un giorno. L’elenco parte dalle date più recenti. In stagione di raccolta indica quali colture controllare per verificare la maturità.',
        'Sul computer, Menu → Lavori di oggi elenca le attività dell’orto in ritardo e quelle in programma per oggi. Scegline una per aprirla sul calendario completo.',
        'Nella scheda Attività, usa Pianifica attività per partire dalla data selezionata. Se non hai una bozza aperta, scegline una. Puoi rivedere il lavoro proposto o aggiungere un’attività.',
        'In Indicazioni stagionali, passa dalla vista mensile a quella annuale e filtra per coltura, varietà o attività. In questo orto limita l’elenco alle colture dell’orto. Se la tua regione non è coperta, scegli un calendario di riferimento disponibile.',
        'Chi possiede l’orto può attivare la sincronizzazione da Attività e aggiungere il link di sola lettura a Google Calendar o Apple Calendar. Sul telefono, la sincronizzazione è nel menu Strumenti. Puoi sostituire il link o disattivare la sincronizzazione.',
      ],
      keywords: 'agenda eventi mese anno planning periodo maturazione raccolta calendario stagionale ripeness work',
    },
    history: {
      title: 'Esaminare e correggere la cronologia',
      summary:
        'Stato attuale mostra l’ultima disposizione completata alla data selezionata. Il pannello Cronologia in Bozze ti permette di confrontarla con il progetto.',
      details: [
        'Usa il Calendario per navigare per data e aprire una disposizione pianificata o registrata. Lo Stato attuale cambia quando registri il lavoro svolto. Usa Oggi per tornare all’ultimo stato registrato.',
        'In Bozze, apri Cronologia per vedere colture, pacciamatura e lavori registrati. Seleziona una proda per controllare il terreno che occupa o passa al Semenzaio per consultarne le attività recenti e le quantità disponibili.',
        'Scegli Correggi registrazione su una disposizione registrata, modifica i dati e scegli Salva correzione. Si aggiorna soltanto la registrazione selezionata. Annulla correzione ti riporta al lavoro precedente.',
        'Elimina registrazione rimuove la disposizione selezionata dopo la conferma. L’attività collegata rimane completata.',
      ],
      keywords: 'cronologia passato rettifica correggere stato reale eventi elimina storico history',
    },
    outcomes: {
      title: 'Registrare raccolte parziali, finali e perdite',
      summary:
        'Usa la mappa della proda nello stato registrato di oggi per annotare cosa è successo alle piante in fila.',
      details: [
        'Apri la proda registrata e scegli Seleziona piante. Scegli un’area, poi seleziona le piante nella mappa oppure usa Seleziona tutte, Seleziona coltura o Seleziona per fila.',
        'Con Registra raccolta parziale, le piante restano attive. Segna come raccolte e Segna come morte liberano le posizioni selezionate nello stato attuale.',
        'Scegli la data di oggi o una data precedente e aggiungi un commento se vuoi. Per una raccolta parziale o finale, puoi indicare il peso in grammi di ogni coltura.',
        'Ritrovi la registrazione completata in Attività o nel Calendario. Le Statistiche delle piante mostrano i totali e il dettaglio per coltura nei riepiloghi e nelle schede delle aree.',
      ],
      keywords: 'resa peso grammi raccolta parziale finale mortalità piante morte perdite statistiche',
    },
    observations: {
      title: 'Prendere note e gestire le compostiere',
      summary:
        'Registra osservazioni con una data e una foto facoltativa. Disponi le compostiere in una bozza e registra quanto sono piene.',
      details: [
        'Apri Note o aggiungi una nota dall’orto, da una proda, da un’area, da una compostiera o dal semenzaio. Scegli la data, il luogo ed eventualmente una categoria. Scrivi la nota e, se vuoi, scatta o scegli una foto.',
        'Usa i filtri del taccuino per trovare le osservazioni. Usa i comandi di modifica o eliminazione sulla nota. Il luogo registrato nella nota rimane visibile anche se l’elemento viene rimosso.',
        'Apri una bozza e scegli Aggiungi compostiera sulla mappa dell’orto. Trascina una compostiera per spostarla, oppure selezionala per modificarla o rimuoverla. Pianifica bozza elenca poi ogni modifica come un lavoro a sé, da mettere in calendario o da registrare nel giorno in cui l’hai fatto.',
        'In Stato attuale seleziona una compostiera per vederne la capacità e la cronologia del riempimento. Scegli una percentuale e usa Salva livello di riempimento.',
      ],
      keywords: 'diario taccuino osservazioni foto immagine fotocamera filtro compost compostiera riempimento capacità',
    },
    catalogue: {
      title: 'Consultare e gestire il catalogo',
      summary:
        'Il Catalogo è condiviso tra gli orti. Le sezioni Piante, Pacciamatura e Prodotti raccolgono i riferimenti usati nei piani e nei consigli. Gli amministratori del catalogo possono gestire le voci.',
      details: [
        'Apri Menu → Catalogo. Cerca famiglie, colture, varietà, miscugli o materiali da pacciamatura. Segui i collegamenti alle voci correlate o usa Precedente e Successiva per scorrere l’elenco.',
        'Le schede delle colture riportano le distanze e possono includere cure, profondità di impianto, consociazioni, rotazioni, periodi stagionali e preferenze lunari. Le colture possono riprendere le distanze della famiglia e le varietà le impostazioni della coltura.',
        'Gli amministratori usano le azioni disponibili per aggiungere, modificare o rimuovere le voci. I collegamenti ad altre voci possono impedirne la rimozione. Dopo aver salvato l’originale, usa il globo accanto a un campo per gestirne il testo in inglese e in italiano.',
        'Dove disponibile, la traduzione nella lingua dell’interfaccia compare sotto il testo originale quando è diversa. Gli amministratori possono aggiungere una foto a una varietà o a un prodotto.',
        'Le disposizioni e le registrazioni conservano i riferimenti acquisiti al salvataggio. Per usare i riferimenti più recenti della pacciamatura in una bozza, scegli Usa le impostazioni del catalogo sullo strato.',
      ],
      keywords:
        'catalogue scheda botanica specie varietà cultivar famiglia miscuglio amministratore traduzioni riferimenti',
    },
    preferences: {
      title: 'Account, lingua e scorciatoie',
      summary:
        'Apri Menu → Account per gestire la password, la sessione e la lingua dell’interfaccia. Il pulsante del tema e la scelta del tema nel Menu cambiano l’aspetto su questo dispositivo.',
      details: [
        'Accedi con l’email e la password che hai ricevuto; la prima volta Myco ti chiede di sceglierne una tua. Se la dimentichi, chiedi a chi ti ha dato accesso. Apri Account per vedere quale indirizzo stai usando, cambiare la password o uscire.',
        'In Lingua dell’interfaccia, scegli English, Italiano o Usa la lingua del browser. La scelta vale per il tuo account. Il tema segue il dispositivo finché non scegli Chiaro o Scuro nel Menu o non premi il pulsante del tema. Scegli Come il dispositivo per tornare a seguirlo.',
        'Sul computer, premi ? o scegli Menu → Scorciatoie da tastiera per vedere tutti i tasti. Usa Ctrl/Cmd+Z per annullare e Ctrl/Cmd+Maiusc+Z o Ctrl+Y per ripetere. Gli editor dell’orto e della proda conservano fino a 20 modifiche ciascuno finché rimangono aperti. Una nuova modifica azzera le azioni da ripetere.',
        'Con il disegno attivo, usa le frecce per selezionare, Invio per aprire ed Esc per deselezionare; Maiusc e le frecce muovono la vista, + e - cambiano lo zoom, Alt e le frecce spostano la proda selezionata. Usa Ctrl/Cmd+C e Ctrl/Cmd+V per copiare e incollare prode o aree. Puoi incollare un’area in un’altra proda dello stesso orto se c’è spazio. Canc o Backspace elimina la proda selezionata nell’editor dell’orto. Tra le piante di un trapianto, le frecce passano dall’una all’altra.',
      ],
      keywords:
        'accesso registrazione password dimenticata login logout preferenze interfaccia inglese italiano tema chiaro scuro tastiera annulla ripeti copia incolla',
    },
  } satisfies Record<keyof typeof englishGuide.topics, GuideTopic>,
};
