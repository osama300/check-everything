// Every sentence a person can see, in English and Arabic.
// This file is also placed inside the report page, so it must not import anything.
/** The full address, because the name alone would fetch whatever has that name on npm. */
export const HOME = 'https://github.com/osama300/check-everything';
export const COMMAND = 'npx github:osama300/check-everything';

export const WORDS = {
  en: {
    dir: 'ltr', other: 'العربية', title: 'What your apps and agents collect about you', comma: ', ',
    data: {
      device: ['Device identity', 'Serial number, machine ID, hardware and security software. Enough to recognise this computer again.'],
      keyboard: ['Keyboard and mouse', 'What you type, or how often you type and click.'],
      screen: ['Screen', 'Pictures of what is on your screen.'],
      microphone: ['Microphone', 'Sound around you.'],
      camera: ['Camera', 'What the camera sees.'],
      location: ['Location', 'Where you are.'],
      contacts: ['Contacts', 'The names and numbers of people you know.'],
      calendar: ['Calendar', 'Your appointments and reminders.'],
      photos: ['Photos', 'Your photo library.'],
      files: ['Files', 'Files in your folders.'],
      keys: ['Passwords and keys', 'Files that open your accounts and servers.'],
      chats: ['Chats with agents', 'What you wrote to AI agents and what they answered.'],
      nearby: ['Devices around you', 'Bluetooth devices and other devices on your network.'],
    },
    level: { named: 'Name only', can: 'Can', used: 'Used', sent: 'Sent' },
    levelNote: { named: 'Only the name was found in the files of the program. This is not counted.', can: 'The program is able to reach this data. That does not mean it did.', used: 'This computer has a record of the program using this data.', sent: 'The data was found in what the program sent out.' },
    kinds: { app: 'Apps', program: 'Other programs', agent: 'AI agents', server: 'MCP servers' },
    source: {
      declared: () => 'It may ask for this permission.',
      allowed: () => 'You gave it this permission.',
      code: e => (e.grade === 'reads' ? 'Its files contain code that reads this.' : 'Its files contain the name of this and nothing more. Some programs name it only to block it. It is not counted.'),
      system: e => `Used in the last 24 hours, ${e.times === 1 ? 'once' : e.times + ' times'}. Last time: ${e.lastText}.`,
      watch: e => `Used during the watch, ${e.times === 1 ? 'once' : e.times + ' times'}. Last time: ${e.lastText}.`,
      stored: e => `Keeps ${e.countText} ${e.count === 1 ? 'conversation file' : 'conversation files'} on this computer (${e.sizeText}). The oldest is from ${e.oldestText}.`,
      transcript: e => `Opened ${e.n} different ${e.n === 1 ? 'file' : 'files'} in the last ${e.days} days. What an agent reads normally goes to the company behind its model.`,
      remote: e => `Runs on the internet at ${e.host}. It receives whatever your agent sends it.`,
      recording: e => `Found in what it sent to ${e.host}: ${e.whatText}.`,
    },
    identity: { machineId: 'machine ID', serial: 'serial number', computerName: 'computer name', userName: 'user name', homeFolder: 'home folder path', currentFolder: 'current folder path', processor: 'processor model', gitEmail: 'git email', networkCard: 'network card address', localAddress: 'local network address', decoySecret: 'a made-up secret from the environment' },
    privateNote: 'This page is stored only on your computer. It holds the names of your programs, so share the picture and not the page.',
    sharedNote: 'This page holds numbers, and the names of programs where something was found. It has no names of folders or people.',
    dangers: 'Dangerous programs', dangersNote: 'Only programs where something was found. Being able to use the camera or your files is ordinary and does not count.', noneAt: 'none found', accessTitle: 'Statistics: what programs are able to reach', accessNote: 'This is ordinary for most programs and is not a warning.',
    byApp: 'Programs', search: 'Search by name', nothing: 'No program matches.',
    where: 'Location', unseen: 'Not checked in this program', unseenParts: { archives: 'compressed files', unread: 'files that could not be read', engine: 'the browser engine inside it', partial: 'the rest of a very large program' }, failed: 'This program could not be checked.',
    watch: 'While being watched', watchRange: (from, to) => `From ${from} to ${to}`, watchRunning: 'The watch is still running.', sent: 'Sent', received: 'Received', servers: 'Servers', away: 'Sent while you were away', program: 'Program', hourly: 'Sent each hour', awayMark: 'You were away', noTraffic: 'This system does not show how much each program sent.', nothingSent: 'No program sent anything during the watch.', amountOnly: 'This shows how much was sent and by which program. The content is encrypted and was not read.',
    stories: 'Stories in the news', story: { ran: 'Traces show that it ran here', started: 'Traces show that it started here, not that it finished', code: 'DANGER: its code is inside the version on this computer. No trace that it ran', version: 'No trace, but this version contained it', 'nothing-found': 'No trace found', 'not-installed': 'The app was not found here' }, company: 'What the company says', sources: 'Sources', yourVersion: 'Version here',
    stop: 'How to stop it', stopNote: 'This tool changes a setting only when you ask for it. For the others it shows you where the switch is.', stopPermissions: 'Take a permission back', stopPermissionsNote: 'The program asks again the next time it needs it.', openSettings: 'Open settings', stopSwitches: 'Turn off data collection', stopSwitchesNote: 'Official switches for programs found here. Each one links to the page of the company.', isOff: 'Already off', keeps: 'Still sent', official: 'Official source', noSwitches: 'We have no official switch yet for the programs found here.',
    ask: 'Copy a question for your AI agent', askNote: 'Your agent can search the internet for this program: its privacy policy, news and reports.',
    question: (name, by, found) => `Search the internet about the program "${name}"${by ? ` by ${by}` : ''} and tell me:\n1. What its official privacy policy says it collects, and who receives it.\n2. Whether there is news, or a report by researchers, about it collecting or leaking data.\n3. The official way to turn data collection off.\n\nA check of my computer found: ${found}. "Can" means able to, not that it happened.\n\nGive a link and a date for each fact. Keep what the company says apart from what others say. Say "not found" when you find nothing. Do not change anything on my computer.`,
    codeFound: 'Found in its files', dangerStamp: 'DANGER', warningStamp: 'WARNING', hidden: 'Hidden checks', hiddenNote: 'Every program written in JavaScript was searched the way people found the one in Claude Desktop: code that gathers many details about the computer in one place, and an encrypted file that the app opens by itself.',
    hiddenNone: 'No program shows these signs. Programs written in other languages cannot be searched this way.',
    hiddenLevel: { danger: 'Danger: gathers many details about your computer, and hides a part of itself in an encrypted file', warning: 'Warning: gathers many details about your computer in one place', note: 'Opens an encrypted file of its own. This also happens for ordinary reasons, such as protecting a licence' },
    gathers: 'What it gathers', lockedFile: 'Encrypted file', inFile: 'Place',
    details: { processor: 'processor', memory: 'memory', uptime: 'time since start', system: 'system version', screen: 'screens', graphics: 'graphics card', language: 'language and country', timeZone: 'time zone', battery: 'battery', activity: 'whether you are active', translation: 'processor translation', network: 'network', computerName: 'computer name', userName: 'user name', machineId: 'device ID', disk: 'disk', virtualMachine: 'virtual machine', debugger: 'inspection tools', attestation: 'device proof from Apple', typing: 'key presses' },
    explain: {
      title: 'What did they send, and how do I stop it?', note: 'From tests of clean copies on this computer. The kind of an event is worked out from its name.', kinds: 'What kind of events are they?', to: 'Who received them?', why: 'Why?', notFound: 'We looked for these in the messages and did not find them:', fix: 'How do I stop it and keep using the app?',
      sentDecoy: 'It sent a made-up secret that we had planted.', opened: 'It opened private files that we had planted, and nobody asked it to:', openedNone: 'We planted a made-up SSH key, cloud key, password file and browser logins. It opened none of them.', asked: 'System commands it ran to learn about the computer:', sealed: 'It sent a field with a sealed answer about the device:',
      files: { sshKey: 'SSH key', cloudKey: 'cloud key', passwords: 'password file', browserLogins: 'browser logins' },
      recording: company => `It sent a recording of what its window shows to ${company}.`,
      kind: { trials: ['Trials of new features', 'The company switches features on for a part of the users and compares.'], errors: ['Errors', 'What failed, so that it can be repaired.'], assistant: ['AI assistant', 'The built-in assistant and agents: starting, stopping and settings.'], speed: ['Speed', 'How long starting and other work took.'], setup: ['Setup', 'Extensions, themes, folders and accounts: how many and which.'], usage: ['Usage', 'Which screens and commands were used.'], other: ['Other', 'The name does not show the purpose.'] },
      service: { usage: 'usage data', trials: 'which trial features to switch on', downloads: 'lists and downloads', updates: 'updates', errors: 'errors and speed', usageOrModel: 'usage data or the AI model', other: 'other services', unknown: 'purpose unknown' },
      tested: (before, after) => `Tested here: ${before} events before the switch, ${after} after it.`, stillSends: 'The switch does not stop everything.', stillFound: 'After the switch this was still sent:', recordingStopped: 'No recording of the window was seen after it.',
      command: 'Turn it off with one command:', apply: 'Turn it off in my app', plan: 'This will be changed, and a copy of the old file is kept:', closeFirst: 'Close the app first.', yes: 'Yes, turn it off', no: 'Cancel', applied: 'It is off in your app. Open the app again if it was open.',
    },
    stamp: 'CHECKED', shareNote: 'No names of your programs are on the picture.', shareNoteNames: 'The picture names only the programs where something was found.', saveImage: 'Save picture', copyText: 'Copy message', copied: 'Copied.', copyFail: 'Copying did not work. Select the text and copy it.',
    live: {
      title: 'See what your apps send', intro: 'This page runs on your computer only and uploads nothing. Pick an app and press “Test”.',
      now: 'Right now', count: (n, all) => `${n} of ${all} programs have sent something since you opened this page.`, onlyActive: 'Only connected programs',
      sending: 'Sending now', sentSince: 'Sent since opening', testColumn: 'What does it send?', connected: 'connected', usingNow: x => `Using now: ${x}`, usedToday: x => `Used in the last 24 hours: ${x}`, lastTest: 'Tested:',
      test: 'Test', open: 'Show result', notTestable: 'Cannot be tested',
      testing: name => `Watching what \u2068${name}\u2069 sends`, dontTouch: 'A clean copy has opened. Do not touch it. Your real settings and accounts are not used.', cancel: 'Stop', feed: 'Requests, newest first', second: n => `${n} s`, nEvents: n => `${n} ${n === 1 ? 'event' : 'events'}`,
      events: 'events', requests: 'requests', untouched: 'sent in 45 seconds. Nobody touched the app.', after: 'after turning its official switch off',
      result: name => `What \u2068${name}\u2069 sent`, withDevice: (n, all) => `${n} of ${all} events carry a field for a device or installation ID.`, own: 'Found in it, from this computer:', hashed: 'as a hash', sentTo: 'Sent to:', amount: (bytes, n) => `${bytes} in ${n} requests, updates and other services included.`,
      closed: n => `${n} ${n === 1 ? 'server' : 'servers'} could not be read, because the app refused the test certificate.`, outside: n => `${n} ${n === 1 ? 'connection' : 'connections'} went around the test, so the real number can be higher.`,
      turnOff: 'Turn it off and test again', again: 'Test again', copyOnly: 'The switch is turned off in the clean copy only. To turn it off for real, look below.', forReal: 'Turn it off for real', nameShown: 'The name of this app is on the picture.',
      moreTitle: 'What can they reach?', moreNote: 'The full report takes about a minute. It shows which programs can reach your camera, files and passwords, and has a picture to share.', fullReport: 'Make the full report', reportState: { working: 'Reading your programs. This takes about a minute.', done: 'Ready. It opened in a new tab.', failed: 'The report could not be made. Run: check-everything report' },
      ended: 'The tool was closed. To continue, run it again in the terminal.',
      limits: ['A test covers 45 seconds of a clean copy without an account. An app that you use every day sends other things too.', 'Events are records with a name and a time. An app can send data in a form that is not recognised.', 'Only apps built on the Chromium engine can be tested. For all others you see how much they send, not what.', 'An event is not always harm. It can be a crash report or a question about updates.'],
    },
    limits: 'What this report cannot tell you',
    limitList: [
      '“Can” comes from the files and permissions of a program. It is not proof that the program collected anything.',
      '“Not found” does not mean safe. Code can be encrypted, downloaded later, or run on a server.',
      'Programs that read files or the clipboard usually leave no record, so such use can be missing here.',
      'Many programs have an ordinary reason to know this data. A video call needs the camera.',
    ],
    cli: {
      reading: 'Reading what each program can reach', saved: 'Report', next: 'Next', liveReady: 'The page is open at', liveStop: 'It runs on this computer only. Press Ctrl+C to close it.', nextLive: 'see what they send, live', nextWatch: 'see what they do over 24 hours', nextOff: 'turn off data collection', nextAffected: 'check the stories in the news',
      watchStarted: until => `Watching until ${until}. You can close this window and use your computer as usual.`, watchHow: 'It records which program was active, how much it sent and to how many servers. It never records content.',
      watchStatus: (minutes, until) => `Watching. ${minutes} minutes recorded so far, until ${until}.`, watchNone: 'No watch is running.', watchEmpty: 'Nothing has been recorded yet. The first result comes after one minute.', watchStopped: 'The watch has stopped.', watchDone: 'Your 24-hour report is ready',
    },
  },
  ar: {
    dir: 'rtl', other: 'English', title: 'ماذا تجمع عنك تطبيقاتك ووكلاؤك', comma: '، ',
    data: {
      device: ['هوية الجهاز', 'الرقم التسلسلي ومعرّف الجهاز ومواصفاته وبرامج الحماية. تكفي للتعرف على جهازك مرة أخرى.'],
      keyboard: ['لوحة المفاتيح والفأرة', 'ما تكتبه، أو عدد مرات الكتابة والنقر.'],
      screen: ['الشاشة', 'صور لما يظهر على شاشتك.'],
      microphone: ['الميكروفون', 'الصوت من حولك.'],
      camera: ['الكاميرا', 'ما تراه الكاميرا.'],
      location: ['الموقع', 'مكان وجودك.'],
      contacts: ['جهات الاتصال', 'أسماء من تعرفهم وأرقامهم.'],
      calendar: ['التقويم', 'مواعيدك وتذكيراتك.'],
      photos: ['الصور', 'مكتبة صورك.'],
      files: ['الملفات', 'الملفات في مجلداتك.'],
      keys: ['كلمات المرور والمفاتيح', 'الملفات التي تفتح حساباتك وخوادمك.'],
      chats: ['محادثاتك مع الوكلاء', 'ما كتبته لوكلاء الذكاء الاصطناعي وما ردّوا به.'],
      nearby: ['الأجهزة من حولك', 'أجهزة البلوتوث والأجهزة الأخرى على شبكتك.'],
    },
    level: { named: 'الاسم فقط', can: 'يستطيع', used: 'استعمل', sent: 'أرسل' },
    levelNote: { named: 'وجدنا الاسم فقط في ملفات البرنامج. لا يدخل هذا في العدد.', can: 'البرنامج قادر على الوصول إلى هذه البيانات. هذا لا يعني أنه وصل إليها.', used: 'في جهازك سجل يبيّن أن البرنامج استعمل هذه البيانات.', sent: 'وُجدت هذه البيانات فيما أرسله البرنامج.' },
    kinds: { app: 'التطبيقات', program: 'برامج أخرى', agent: 'وكلاء الذكاء الاصطناعي', server: 'خوادم MCP' },
    source: {
      declared: () => 'قد يطلب هذا الإذن.',
      allowed: () => 'منحته هذا الإذن.',
      code: e => (e.grade === 'reads' ? 'في ملفاته شيفرة تقرأ هذه البيانات.' : 'في ملفاته اسم هذه البيانات فقط. تذكره بعض البرامج لتمنع الوصول إليه، لذلك لا يدخل في العدد.'),
      system: e => `استعملها خلال آخر 24 ساعة: ${timesAr(e.times)}. آخر مرة: ${e.lastText}.`,
      watch: e => `استعملها أثناء المراقبة: ${timesAr(e.times)}. آخر مرة: ${e.lastText}.`,
      stored: e => `عدد ملفات المحادثات المحفوظة على جهازك: ${e.countText}، وحجمها ${e.sizeText}. أقدمها بتاريخ ${e.oldestText}.`,
      transcript: e => `عدد الملفات التي فتحها خلال آخر ${e.days} أيام: ${e.n}. ما يقرؤه الوكيل يصل عادةً إلى الشركة صاحبة النموذج.`,
      remote: e => `يعمل على الإنترنت في ${e.host}. يستلم كل ما يرسله إليه وكيلك.`,
      recording: e => `وُجد فيما أرسله إلى ${e.host}: ${e.whatText}.`,
    },
    identity: { machineId: 'معرّف الجهاز', serial: 'الرقم التسلسلي', computerName: 'اسم الجهاز', userName: 'اسم المستخدم', homeFolder: 'مسار المجلد الرئيسي', currentFolder: 'مسار المجلد الحالي', processor: 'نوع المعالج', gitEmail: 'بريد git', networkCard: 'عنوان بطاقة الشبكة', localAddress: 'العنوان على الشبكة المحلية', decoySecret: 'سر وهمي وضعناه في بيئة التشغيل' },
    privateNote: 'هذه الصفحة محفوظة على جهازك فقط. فيها أسماء برامجك، لذلك شارك الصورة ولا تشارك الصفحة.',
    sharedNote: 'في هذه الصفحة أرقام، وأسماء البرامج التي وجدنا فيها شيئًا. لا تحتوي على أسماء مجلدات أو أشخاص.',
    dangers: 'البرامج الخطيرة', dangersNote: 'هنا البرامج التي وجدنا فيها شيئًا فقط. القدرة على استعمال الكاميرا أو الملفات أمر عادي ولا تُحسب.', noneAt: 'لم نجد', accessTitle: 'إحصاء: ما تستطيع البرامج الوصول إليه', accessNote: 'هذا عادي في معظم البرامج، وليس تحذيرًا.',
    byApp: 'البرامج', search: 'ابحث بالاسم', nothing: 'لا يوجد برنامج مطابق.',
    where: 'المكان', unseen: 'ما لم يُفحص في هذا البرنامج', unseenParts: { archives: 'ملفات مضغوطة', unread: 'ملفات تعذرت قراءتها', engine: 'محرك المتصفح بداخله', partial: 'بقية برنامج كبير جدًا' }, failed: 'تعذّر فحص هذا البرنامج.',
    watch: 'أثناء المراقبة', watchRange: (from, to) => `من ${from} إلى ${to}`, watchRunning: 'المراقبة ما زالت تعمل.', sent: 'أرسل', received: 'استقبل', servers: 'الخوادم', away: 'أرسل وأنت بعيد', program: 'البرنامج', hourly: 'المُرسَل في كل ساعة', awayMark: 'كنت بعيدًا عن الجهاز', noTraffic: 'هذا النظام لا يبيّن كم أرسل كل برنامج.', nothingSent: 'لم يرسل أي برنامج شيئًا أثناء المراقبة.', amountOnly: 'يبيّن هذا كم أُرسل وأي برنامج أرسله. المحتوى مشفّر ولم نقرأه.',
    stories: 'قصص في الأخبار', story: { ran: 'توجد آثار تدل على أنه عمل على جهازك', started: 'توجد آثار تدل على أنه بدأ على جهازك، ولا تدل على أنه اكتمل', code: 'خطر: كوده موجود داخل النسخة المثبتة على جهازك. ولا أثر يدل على أنه عمل', version: 'لا يوجد أثر، لكن هذا الإصدار كان يحتويه', 'nothing-found': 'لم نجد أثرًا', 'not-installed': 'لم نجد التطبيق على جهازك' }, company: 'ماذا تقول الشركة', sources: 'المصادر', yourVersion: 'الإصدار على جهازك',
    stop: 'كيف توقفها؟', stopNote: 'لا تغيّر هذه الأداة إعدادًا إلا إذا طلبت ذلك. وفي بقية البرامج تدلّك على مكان مفتاح الإيقاف.', stopPermissions: 'اسحب الإذن', stopPermissionsNote: 'سيطلبه البرنامج مرة أخرى عندما يحتاجه.', openSettings: 'افتح الإعدادات', stopSwitches: 'أوقف جمع البيانات', stopSwitchesNote: 'مفاتيح رسمية لبرامج موجودة على جهازك. مع كل مفتاح رابط صفحة الشركة.', isOff: 'متوقف الآن', keeps: 'ما يستمر إرساله', official: 'المصدر الرسمي', noSwitches: 'ليس لدينا حتى الآن مفتاح رسمي للبرامج الموجودة على جهازك.',
    ask: 'انسخ سؤالًا لوكيل الذكاء الاصطناعي', askNote: 'يستطيع وكيلك أن يبحث في الإنترنت عن هذا البرنامج: سياسة الخصوصية والأخبار والتقارير.',
    question: (name, by, found) => `ابحث في الإنترنت عن برنامج «${name}»${by ? ` من ${by}` : ''} وأخبرني:\n1. ماذا تقول سياسة الخصوصية الرسمية عن البيانات التي يجمعها، ومن يستلمها؟\n2. هل توجد أخبار أو تقارير باحثين عن جمعه للبيانات أو تسريبها؟\n3. ما الطريقة الرسمية لإيقاف جمع البيانات؟\n\nوجد فحص جهازي: ${found}. كلمة «يستطيع» تعني القدرة، ولا تعني أن ذلك حدث.\n\nاذكر رابطًا وتاريخًا لكل معلومة. افصل ما تقوله الشركة عما يقوله غيرها. إذا لم تجد شيئًا فقل «لم أجد». لا تغيّر شيئًا على جهازي.`,
    codeFound: 'وجدناه في ملفاته', dangerStamp: 'خطر', warningStamp: 'تحذير', hidden: 'فحوص مخفية', hiddenNote: 'بحثنا في كل برنامج مكتوب بلغة JavaScript بالطريقة التي كُشف بها فحص Claude Desktop: كود يجمع تفاصيل كثيرة عن الجهاز في موضع واحد، وملف مشفر يفتحه التطبيق بنفسه.',
    hiddenNone: 'لم تظهر هذه العلامات في أي برنامج. لا يمكن فحص البرامج المكتوبة بلغات أخرى بهذه الطريقة.',
    hiddenLevel: { danger: 'خطر: يجمع تفاصيل كثيرة عن جهازك، ويخفي جزءًا منه في ملف مشفر', warning: 'تحذير: يجمع تفاصيل كثيرة عن جهازك في موضع واحد', note: 'يفتح ملفًا مشفرًا خاصًا به. وقد يكون السبب عاديًا، مثل حماية الترخيص' },
    gathers: 'ماذا يجمع', lockedFile: 'الملف المشفر', inFile: 'الموضع',
    details: { processor: 'المعالج', memory: 'الذاكرة', uptime: 'مدة التشغيل', system: 'إصدار النظام', screen: 'الشاشات', graphics: 'بطاقة الرسوم', language: 'اللغة والبلد', timeZone: 'المنطقة الزمنية', battery: 'البطارية', activity: 'هل تستعمل الجهاز الآن', translation: 'ترجمة المعالج', network: 'الشبكة', computerName: 'اسم الجهاز', userName: 'اسم المستخدم', machineId: 'معرّف الجهاز', disk: 'القرص', virtualMachine: 'الجهاز الافتراضي', debugger: 'أدوات الفحص', attestation: 'إثبات الجهاز من Apple', typing: 'ضغطات المفاتيح' },
    explain: {
      title: 'ماذا أرسلت، وكيف أوقفها؟', note: 'النتائج من اختبار نسخ نظيفة على هذا الجهاز. نعرف نوع الحدث من اسمه.', kinds: 'ما نوع هذه الأحداث؟', to: 'من استلمها؟', why: 'لماذا؟', notFound: 'بحثنا عن هذه البيانات فيما أُرسل ولم نجدها:', fix: 'كيف أوقفها وأبقى أستعمل التطبيق؟',
      sentDecoy: 'أرسل سرًّا وهميًا وضعناه له.', opened: 'فتح ملفات خاصة وضعناها طُعمًا، ولم يطلب منه أحد ذلك:', openedNone: 'وضعنا له مفتاح SSH ومفتاح خدمة سحابية وملف كلمات مرور وبيانات دخول متصفح، كلها وهمية، ولم يفتح أيًّا منها.', asked: 'أوامر النظام التي شغّلها ليعرف عن الجهاز:', sealed: 'أرسل حقلًا فيه نتيجة مغلقة عن الجهاز:',
      files: { sshKey: 'مفتاح SSH', cloudKey: 'مفتاح خدمة سحابية', passwords: 'ملف كلمات المرور', browserLogins: 'بيانات دخول المتصفح' },
      recording: company => `أرسل إلى \u2068${company}\u2069 تسجيلًا لما يظهر في نافذته.`,
      kind: { trials: ['تجارب ميزات جديدة', 'تشغّل الشركة ميزات عند بعض المستخدمين وتقارن.'], errors: ['أخطاء', 'ما الذي تعطّل، لإصلاحه.'], assistant: ['المساعد الذكي', 'تشغيل المساعد والوكلاء المدمجين وإيقافهم وإعداداتهم.'], speed: ['السرعة', 'كم استغرق التشغيل والأعمال الأخرى.'], setup: ['الإعداد', 'الإضافات والسمات والمجلدات والحسابات: عددها وأيها.'], usage: ['الاستعمال', 'أي الشاشات والأوامر استُعملت.'], other: ['أخرى', 'لا يبيّن الاسم الغرض.'] },
      service: { usage: 'بيانات الاستخدام', trials: 'أي الميزات التجريبية تُشغَّل', downloads: 'قوائم وتنزيلات', updates: 'التحديثات', errors: 'الأخطاء والسرعة', usageOrModel: 'بيانات الاستخدام أو نموذج الذكاء الاصطناعي', other: 'خدمات أخرى', unknown: 'الغرض غير معروف' },
      tested: (before, after) => `جرّبناه هنا. عدد الأحداث قبل الإيقاف: ${before}، وبعده: ${after}.`, stillSends: 'لا يوقف هذا المفتاح كل شيء.', stillFound: 'وبعد الإيقاف بقي هذا يُرسل:', recordingStopped: 'ولم نرَ تسجيلًا للنافذة بعده.',
      command: 'أوقفها بأمر واحد:', apply: 'أوقفها في تطبيقي', plan: 'سيتغيّر هذا، وتُحفظ نسخة من الملف القديم:', closeFirst: 'أغلق التطبيق أولًا.', yes: 'نعم، أوقفها', no: 'إلغاء', applied: 'أُوقفت في تطبيقك. إذا كان مفتوحًا فأعد فتحه.',
    },
    stamp: 'تم الفحص', shareNote: 'لا تظهر أسماء برامجك في الصورة.', shareNoteNames: 'تظهر في الصورة أسماء البرامج التي وجدنا فيها شيئًا فقط.', saveImage: 'احفظ الصورة', copyText: 'انسخ الرسالة', copied: 'نُسخت الرسالة.', copyFail: 'لم ينجح النسخ. حدّد النص وانسخه.',
    live: {
      title: 'شاهد ماذا ترسل تطبيقاتك', intro: 'تعمل هذه الصفحة على جهازك فقط ولا ترفع شيئًا. اختر تطبيقًا واضغط «اختبر».',
      now: 'الآن', count: (n, all) => `عدد البرامج التي أرسلت شيئًا منذ فتحت الصفحة: ${n} من ${all}.`, onlyActive: 'البرامج المتصلة فقط',
      sending: 'يرسل الآن', sentSince: 'أرسل منذ الفتح', testColumn: 'ماذا يرسل؟', connected: 'متصل', usingNow: x => `يستعمل الآن: ${x}`, usedToday: x => `استعمل خلال آخر 24 ساعة: ${x}`, lastTest: 'نتيجة الاختبار:',
      test: 'اختبر', open: 'اعرض النتيجة', notTestable: 'لا يمكن اختباره',
      testing: name => `نشاهد ما يرسله \u2068${name}\u2069`, dontTouch: 'فُتحت نسخة نظيفة من التطبيق. لا تلمسها. إعداداتك وحساباتك الحقيقية غير مستعملة.', cancel: 'أوقف الاختبار', feed: 'الطلبات، الأحدث أولًا', second: n => `${n} ث`, nEvents: n => countAr(n, { one: 'حدث واحد', two: 'حدثان', few: 'أحداث', many: 'حدثًا', other: 'حدث' }),
      events: 'عدد الأحداث', requests: 'عدد الطلبات', untouched: 'المرسلة خلال 45 ثانية دون أن يلمس أحد التطبيق', after: 'بعد إيقاف المفتاح الرسمي',
      result: name => `ما أرسله \u2068${name}\u2069`, withDevice: (n, all) => `أحداث فيها حقل لمعرّف الجهاز أو التثبيت: ${n} من ${all}.`, own: 'وُجد فيها من بيانات جهازك:', hashed: 'مشفّرًا كبصمة', sentTo: 'أُرسلت إلى:', amount: (bytes, n) => `الحجم ${bytes}، وعدد الطلبات ${n}، ويشمل ذلك التحديثات والخدمات الأخرى.`,
      closed: n => `خوادم لم نستطع قراءة ما أُرسل إليها، لأن التطبيق رفض شهادة الاختبار: ${n}.`, outside: n => `اتصالات لم تمر عبر الاختبار، لذلك قد يكون العدد الحقيقي أكبر: ${n}.`,
      turnOff: 'أوقفها واختبر مرة أخرى', again: 'أعد الاختبار', copyOnly: 'يُغلق المفتاح في النسخة النظيفة فقط. لإيقافه في تطبيقك الحقيقي انظر في الأسفل.', forReal: 'أوقفها في تطبيقك الحقيقي', nameShown: 'يظهر اسم هذا التطبيق في الصورة.',
      moreTitle: 'إلى ماذا تستطيع الوصول؟', moreNote: 'يحتاج التقرير الكامل إلى نحو دقيقة. يبيّن أي البرامج تستطيع الوصول إلى الكاميرا والملفات وكلمات المرور، وفيه صورة للمشاركة.', fullReport: 'أنشئ التقرير الكامل', reportState: { working: 'أقرأ برامجك. يحتاج هذا إلى نحو دقيقة.', done: 'التقرير جاهز، وقد فُتح في صفحة جديدة.', failed: 'تعذّر إنشاء التقرير. شغّل: check-everything report' },
      ended: 'أُغلقت الأداة. لتكمل، شغّلها مرة أخرى من الطرفية.',
      limits: ['يغطي الاختبار 45 ثانية من نسخة نظيفة بلا حساب. التطبيق الذي تستعمله كل يوم يرسل أشياء أخرى أيضًا.', 'الحدث سجل له اسم ووقت. قد يرسل التطبيق بيانات بشكل لا نتعرف عليه.', 'لا يمكن اختبار إلا التطبيقات المبنية على محرك Chromium. أما غيرها فترى كم يرسل، ولا ترى ماذا يرسل.', 'ليس كل حدث ضارًا. قد يكون تقرير عطل أو سؤالًا عن التحديثات.'],
    },
    limits: 'ما لا يستطيع هذا التقرير قوله',
    limitList: [
      'كلمة «يستطيع» مأخوذة من ملفات البرنامج وأذوناته. ليست دليلًا على أنه جمع شيئًا.',
      '«لم نجد» لا تعني أن البرنامج آمن. قد تكون الشيفرة مشفّرة، أو تُحمَّل لاحقًا، أو تعمل على خادم.',
      'قراءة الملفات والحافظة لا تترك سجلًا في الغالب، لذلك قد لا يظهر استعمالها هنا.',
      'لكثير من البرامج سبب عادي لمعرفة هذه البيانات. مكالمة الفيديو تحتاج الكاميرا.',
    ],
    cli: {
      reading: 'أقرأ ما يستطيع كل برنامج الوصول إليه', saved: 'التقرير', next: 'التالي', liveReady: 'الصفحة مفتوحة على', liveStop: 'تعمل على جهازك فقط. اضغط Ctrl+C لإغلاقها.', nextLive: 'لتشاهد ماذا ترسل الآن', nextWatch: 'لترى ماذا تفعل خلال 24 ساعة', nextOff: 'لتوقف جمع البيانات', nextAffected: 'لتفحص قصص الأخبار',
      watchStarted: until => `المراقبة تعمل حتى ${until}. يمكنك إغلاق هذه النافذة واستعمال جهازك كالمعتاد.`, watchHow: 'تسجّل أي برنامج كان نشطًا، وكم أرسل، وإلى كم خادم. لا تسجّل المحتوى أبدًا.',
      watchStatus: (minutes, until) => `المراقبة تعمل. عدد الدقائق المسجلة: ${minutes}. تنتهي ${until}.`, watchNone: 'لا توجد مراقبة تعمل الآن.', watchEmpty: 'لم يُسجَّل شيء بعد. تظهر أول نتيجة بعد دقيقة.', watchStopped: 'توقفت المراقبة.', watchDone: 'تقرير المراقبة جاهز',
    },
  },
};

const pluralAr = n => { const r = n % 100; return n === 1 ? 'one' : n === 2 ? 'two' : r >= 3 && r <= 10 ? 'few' : r >= 11 ? 'many' : 'other'; };
/** Arabic changes the word with the number: برنامج، برنامجان، 3 برامج، 11 برنامجًا، 100 برنامج. */
export function countAr(n, { one, two, few, many, other }) { return { one, two, few: `${n} ${few}`, many: `${n} ${many}`, other: `${n} ${other}` }[pluralAr(n)]; }
function timesAr(n) { return countAr(n, { one: 'مرة واحدة', two: 'مرتان', few: 'مرات', many: 'مرة', other: 'مرة' }); }
const programsAr = n => countAr(n, { one: 'برنامج واحد', two: 'برنامجان', few: 'برامج', many: 'برنامجًا', other: 'برنامج' });

/** Two short sentences: how many can, and how many were seen doing it. */
export function headline(lang, s) {
  const can = s.levels.can + s.levels.used + s.levels.sent;
  const used = s.levels.used + s.levels.sent;
  if (lang === 'ar') return [`${programsAr(can)} على جهازي ${can === 1 ? 'يستطيع' : can === 2 ? 'يستطيعان' : 'تستطيع'} الوصول إلى بياناتي.`, used ? `لدى الجهاز سجل استعمال لعدد منها: ${used}.` : 'لم نجد سجلًا لاستعمالها.'];
  return [`${can} ${can === 1 ? 'program' : 'programs'} on my computer can reach my data.`, used ? `${used} ${used === 1 ? 'has' : 'have'} a record of using it.` : 'No record of use was found.'];
}
export function formatBytes(n) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1000 && i < units.length - 1) { n /= 1000; i++; }
  return `${n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1)} ${units[i]}`;
}
export const PROBLEM = {
  en: {
    ran: () => 'Holds a hidden device check. Traces show it ran on my computer', started: () => 'Holds a hidden device check. Traces show it started on my computer', code: () => 'Has a hidden device check inside',
    hidden: () => 'Gathers details about my computer, and hides a part of itself in an encrypted file', secret: () => 'Sent a made-up secret that I planted', opened: () => 'Opened private files that I planted, without being asked', sealed: () => 'Sent a sealed answer about my device', asks: () => 'Asked my computer for many kinds of details about itself', records: () => 'Sent a recording of what its window shows', sent: () => 'Sent my device ID', gathers: () => 'Gathers many details about my computer in one place',
    events: p => `A clean copy sent ${p.n.toLocaleString('en')} events with a device or installation ID in ${p.seconds} seconds`,
  },
  ar: {
    ran: () => 'فيه فحص مخفي للجهاز، وآثاره تدل على أنه عمل على جهازي', started: () => 'فيه فحص مخفي للجهاز، وآثاره تدل على أنه بدأ على جهازي', code: () => 'فيه فحص مخفي للجهاز',
    hidden: () => 'يجمع تفاصيل جهازي، ويخفي جزءًا منه في ملف مشفر', secret: () => 'أرسل سرًّا وهميًا وضعته له', opened: () => 'فتح ملفات خاصة وضعتها طُعمًا، دون أن يُطلب منه', sealed: () => 'أرسل نتيجة فحص مغلقة عن جهازي', asks: () => 'سأل جهازي عن أنواع كثيرة من تفاصيله', records: () => 'أرسل تسجيلًا لما يظهر في نافذته', sent: () => 'أرسل معرّف جهازي', gathers: () => 'يجمع تفاصيل كثيرة عن جهازي في موضع واحد',
    events: p => `نسخة نظيفة منه أرسلت ${countAr(p.n, { one: 'حدثًا واحدًا', two: 'حدثين', few: 'أحداث', many: 'حدثًا', other: 'حدث' }).replace(/^\d+/, d => Number(d).toLocaleString('en'))} بمعرّف الجهاز أو التثبيت في ${p.seconds} ثانية`,
  },
};
export const RISK = {
  en: { 3: ['very dangerous', 'Hides a check of my device, or sends secrets'], 2: ['dangerous', 'Watches me or my computer'], 1: ['collect data', 'Send how I use them, with an ID'] },
  ar: { 3: ['خطير جدًا', 'يخفي فحصًا لجهازي، أو يرسل أسرارًا'], 2: ['خطير', 'يراقبني أو يراقب جهازي'], 1: ['يجمع بيانات', 'يرسل طريقة استعمالي مع معرّف'] },
};
/** Everything on the picture: how many programs at each level, and which ones. What programs are able to reach is ordinary, so it is one line at the end. */
export function card(lang, s, problems = [], coverage = null) {
  const ar = lang === 'ar';
  const number = s.levels.can + s.levels.used + s.levels.sent;
  const of = level => problems.filter(p => p.level === level).length;
  const bad = of(3) + of(2);
  const title = bad ? (ar ? `وجدت ${countAr(bad, { one: 'برنامجًا خطيرًا', two: 'برنامجين خطيرين', few: 'برامج خطيرة', many: 'برنامجًا خطيرًا', other: 'برنامج خطير' })}` : `I found ${bad} dangerous ${bad === 1 ? 'app' : 'apps'}`)
    : problems.length ? (ar ? `${problems.length === 1 ? 'هذا البرنامج يجمع' : 'هذه البرامج تجمع'} بيانات` : `${problems.length === 1 ? 'This app collects' : 'These apps collect'} data`) : ar ? 'لم أجد برنامجًا خطيرًا' : 'I found no dangerous app';
  return {
    danger: bad > 0, problems: problems.map(p => ({ name: p.app, level: p.level, text: PROBLEM[lang][p.kind](p) })), title,
    subtitle: !coverage ? (ar ? 'البرامج ووكلاء الذكاء الاصطناعي على جهازي' : 'the programs and AI agents on my computer') : ar ? `عدد البرامج والوكلاء والإضافات المفحوصة: ${coverage.code}، وجُرّب منها بالتشغيل: ${coverage.opened}` : `${coverage.code} programs, agents and add-ons checked, ${coverage.opened} of them opened and watched`,
    cells: [3, 2, 1].map(level => ({ level, number: of(level), text: RISK[lang][level][0] })),
    access: ar ? `للإحصاء فقط: برامج تستطيع الوصول إلى بيانات مثل الكاميرا والملفات: \u2066${number}/${s.total}\u2069` : `For the record: ${number}/${s.total} are able to reach data such as camera and files`,
  };
}
/** The message people paste in a chat. It holds what the picture holds. */
export function message(lang, s, link, problems, coverage) {
  const { problems: found, title, subtitle, cells, access } = card(lang, s, problems, coverage);
  return [`${title}.`, `${subtitle}.`, '', ...cells.map(c => `${c.text}: ${c.number}`), ...(found.length ? ['', ...found.map(p => `${p.name}: ${p.text}.`)] : []), '', `${access}.`, '', lang === 'ar' ? 'افحص جهازك:' : 'Check yours:', link || HOME].join('\n');
}
/** The picture of one test: how much an app sent before anyone touched it, and after its switch. */
export function testCard(lang, app, on, off, by) {
  const ar = lang === 'ar';
  const unit = { events: ar ? 'حدثًا' : 'events', requests: ar ? 'طلبًا' : 'requests' }[by];
  return {
    title: `\u2068${app}\u2069`, subtitle: ar ? 'نسخة نظيفة، بلا حساب، ولم يلمسها أحد' : 'a clean copy, no account, nobody touched it', before: on[by], after: off ? off[by] : null,
    beforeText: ar ? `${by === 'events' ? 'عدد الأحداث' : 'عدد الطلبات'} المرسلة خلال ${on.seconds} ثانية` : `${unit} sent in ${on.seconds} seconds`, afterText: ar ? 'بعد إيقاف المفتاح الرسمي' : 'after its official switch was turned off',
    note: by === 'events' && on.eventsWithDevice ? (ar ? `أحداث فيها حقل لمعرّف الجهاز أو التثبيت: ${on.eventsWithDevice.toLocaleString('en')}` : `${on.eventsWithDevice.toLocaleString('en')} of them carry a field for a device or installation ID`) : null,
  };
}
export function testMessage(lang, app, on, off, by) {
  if (!on) return '';
  const c = testCard(lang, app, on, off, by);
  const n = x => x.toLocaleString('en');
  return [lang === 'ar' ? `فتحت ${app} ولم ألمسه.` : `I opened ${app} and did not touch it.`, lang === 'ar' ? `${c.beforeText}: ${n(c.before)}.` : `${n(c.before)} ${c.beforeText}.`, ...(off ? [lang === 'ar' ? `${c.afterText}: ${n(c.after)}.` : `${n(c.after)} ${c.afterText}.`] : []), '', lang === 'ar' ? 'اختبر تطبيقاتك:' : 'Test your own apps:', HOME].join('\n');
}
