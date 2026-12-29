// Every sentence a person can see, in English and Arabic.
// This file is also placed inside the report page, so it must not import anything.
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
    privateNote: 'This page is stored only on your computer. It holds the names of your programs, so share the picture below and not the page.',
    sharedNote: 'This page holds numbers only. It has no names of programs, folders or people.',
    byApp: 'Programs', search: 'Search by name', nothing: 'No program matches.',
    where: 'Location', unseen: 'Not checked in this program', unseenParts: { archives: 'compressed files', unread: 'files that could not be read', engine: 'the browser engine inside it', partial: 'the rest of a very large program' }, failed: 'This program could not be checked.',
    watch: 'While being watched', watchRange: (from, to) => `From ${from} to ${to}`, watchRunning: 'The watch is still running.', sent: 'Sent', received: 'Received', servers: 'Servers', away: 'Sent while you were away', program: 'Program', hourly: 'Sent each hour', awayMark: 'You were away', noTraffic: 'This system does not show how much each program sent.', nothingSent: 'No program sent anything during the watch.', amountOnly: 'This shows how much was sent and by which program. The content is encrypted and was not read.',
    stories: 'Stories in the news', story: { ran: 'Traces show that it ran here', started: 'Traces show that it started here, not that it finished', version: 'No trace, but this version contained it', 'nothing-found': 'No trace found', 'not-installed': 'The app was not found here' }, company: 'What the company says', sources: 'Sources', yourVersion: 'Version here',
    stop: 'How to stop it', stopNote: 'This tool never changes a setting. It shows you where the switch is.', stopPermissions: 'Take a permission back', stopPermissionsNote: 'The program asks again the next time it needs it.', openSettings: 'Open settings', stopSwitches: 'Turn off data collection', stopSwitchesNote: 'Official switches for programs found here. Each one links to the page of the company.', isOff: 'Already off', keeps: 'Still sent', official: 'Official source', noSwitches: 'We have no official switch yet for the programs found here.',
    ask: 'Copy a question for your AI agent', askNote: 'Your agent can search the internet for this program: its privacy policy, news and reports.',
    question: (name, by, found) => `Search the internet about the program "${name}"${by ? ` by ${by}` : ''} and tell me:\n1. What its official privacy policy says it collects, and who receives it.\n2. Whether there is news, or a report by researchers, about it collecting or leaking data.\n3. The official way to turn data collection off.\n\nA check of my computer found: ${found}. "Can" means able to, not that it happened.\n\nGive a link and a date for each fact. Keep what the company says apart from what others say. Say "not found" when you find nothing. Do not change anything on my computer.`,
    share: 'Share the result', shareNote: 'The picture and the message hold numbers only.', saveImage: 'Save picture', copyText: 'Copy message', copied: 'Copied.', copyFail: 'Copying did not work. Select the text and copy it.',
    limits: 'What this report cannot tell you',
    limitList: [
      '“Can” comes from the files and permissions of a program. It is not proof that the program collected anything.',
      '“Not found” does not mean safe. Code can be encrypted, downloaded later, or run on a server.',
      'Programs that read files or the clipboard usually leave no record, so such use can be missing here.',
      'Many programs have an ordinary reason to know this data. A video call needs the camera.',
    ],
    cli: {
      reading: 'Reading what each program can reach', saved: 'Report', next: 'Next', nextWatch: 'see what they do over 24 hours', nextOff: 'turn off data collection', nextAffected: 'check the stories in the news',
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
    privateNote: 'هذه الصفحة محفوظة على جهازك فقط. فيها أسماء برامجك، لذلك شارك الصورة في الأسفل ولا تشارك الصفحة.',
    sharedNote: 'في هذه الصفحة أرقام فقط. لا تحتوي على أسماء برامج أو مجلدات أو أشخاص.',
    byApp: 'البرامج', search: 'ابحث بالاسم', nothing: 'لا يوجد برنامج مطابق.',
    where: 'المكان', unseen: 'ما لم يُفحص في هذا البرنامج', unseenParts: { archives: 'ملفات مضغوطة', unread: 'ملفات تعذرت قراءتها', engine: 'محرك المتصفح بداخله', partial: 'بقية برنامج كبير جدًا' }, failed: 'تعذّر فحص هذا البرنامج.',
    watch: 'أثناء المراقبة', watchRange: (from, to) => `من ${from} إلى ${to}`, watchRunning: 'المراقبة ما زالت تعمل.', sent: 'أرسل', received: 'استقبل', servers: 'الخوادم', away: 'أرسل وأنت بعيد', program: 'البرنامج', hourly: 'المُرسَل في كل ساعة', awayMark: 'كنت بعيدًا عن الجهاز', noTraffic: 'هذا النظام لا يبيّن كم أرسل كل برنامج.', nothingSent: 'لم يرسل أي برنامج شيئًا أثناء المراقبة.', amountOnly: 'يبيّن هذا كم أُرسل وأي برنامج أرسله. المحتوى مشفّر ولم نقرأه.',
    stories: 'قصص في الأخبار', story: { ran: 'توجد آثار تدل على أنه عمل على جهازك', started: 'توجد آثار تدل على أنه بدأ على جهازك، ولا تدل على أنه اكتمل', version: 'لا يوجد أثر، لكن هذا الإصدار كان يحتويه', 'nothing-found': 'لم نجد أثرًا', 'not-installed': 'لم نجد التطبيق على جهازك' }, company: 'ماذا تقول الشركة', sources: 'المصادر', yourVersion: 'الإصدار على جهازك',
    stop: 'كيف توقفها؟', stopNote: 'لا تغيّر هذه الأداة أي إعداد. تدلّك فقط على مكان مفتاح الإيقاف.', stopPermissions: 'اسحب الإذن', stopPermissionsNote: 'سيطلبه البرنامج مرة أخرى عندما يحتاجه.', openSettings: 'افتح الإعدادات', stopSwitches: 'أوقف جمع البيانات', stopSwitchesNote: 'مفاتيح رسمية لبرامج موجودة على جهازك. مع كل مفتاح رابط صفحة الشركة.', isOff: 'متوقف الآن', keeps: 'ما يستمر إرساله', official: 'المصدر الرسمي', noSwitches: 'ليس لدينا حتى الآن مفتاح رسمي للبرامج الموجودة على جهازك.',
    ask: 'انسخ سؤالًا لوكيل الذكاء الاصطناعي', askNote: 'يستطيع وكيلك أن يبحث في الإنترنت عن هذا البرنامج: سياسة الخصوصية والأخبار والتقارير.',
    question: (name, by, found) => `ابحث في الإنترنت عن برنامج «${name}»${by ? ` من ${by}` : ''} وأخبرني:\n1. ماذا تقول سياسة الخصوصية الرسمية عن البيانات التي يجمعها، ومن يستلمها؟\n2. هل توجد أخبار أو تقارير باحثين عن جمعه للبيانات أو تسريبها؟\n3. ما الطريقة الرسمية لإيقاف جمع البيانات؟\n\nوجد فحص جهازي: ${found}. كلمة «يستطيع» تعني القدرة، ولا تعني أن ذلك حدث.\n\nاذكر رابطًا وتاريخًا لكل معلومة. افصل ما تقوله الشركة عما يقوله غيرها. إذا لم تجد شيئًا فقل «لم أجد». لا تغيّر شيئًا على جهازي.`,
    share: 'شارك النتيجة', shareNote: 'في الصورة والرسالة أرقام فقط.', saveImage: 'احفظ الصورة', copyText: 'انسخ الرسالة', copied: 'نُسخت الرسالة.', copyFail: 'لم ينجح النسخ. حدّد النص وانسخه.',
    limits: 'ما لا يستطيع هذا التقرير قوله',
    limitList: [
      'كلمة «يستطيع» مأخوذة من ملفات البرنامج وأذوناته. ليست دليلًا على أنه جمع شيئًا.',
      '«لم نجد» لا تعني أن البرنامج آمن. قد تكون الشيفرة مشفّرة، أو تُحمَّل لاحقًا، أو تعمل على خادم.',
      'قراءة الملفات والحافظة لا تترك سجلًا في الغالب، لذلك قد لا يظهر استعمالها هنا.',
      'لكثير من البرامج سبب عادي لمعرفة هذه البيانات. مكالمة الفيديو تحتاج الكاميرا.',
    ],
    cli: {
      reading: 'أقرأ ما يستطيع كل برنامج الوصول إليه', saved: 'التقرير', next: 'التالي', nextWatch: 'لترى ماذا تفعل خلال 24 ساعة', nextOff: 'لتوقف جمع البيانات', nextAffected: 'لتفحص قصص الأخبار',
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
/** The one number on the picture. It counts recorded use. When nothing was recorded, it counts what is able to, and says so. */
export function mainNumber(lang, s) {
  const { used, can } = s.sensors;
  const number = used || can;
  if (lang === 'ar') return { number, used: !!used, title: 'فحصت كل شيء', text: used ? 'عدد البرامج التي استعملت الكاميرا أو الميكروفون أو الموقع خلال آخر 24 ساعة' : 'عدد البرامج التي تستطيع الوصول إلى الكاميرا أو الميكروفون أو الموقع', of: `من ${programsAr(s.total)} على جهازي` };
  const programs = number === 1 ? 'program' : 'programs';
  return { number, used: !!used, title: 'I checked everything', text: used ? `${programs} used my camera, microphone or location in the last 24 hours` : `${programs} can reach my camera, microphone or location`, of: `out of ${s.total} on my computer` };
}
/** The message people paste in a chat. Holds numbers only. */
export function message(lang, s, link) {
  const main = mainNumber(lang, s);
  const command = 'npx check-everything';
  return [`${main.title}.`, lang === 'ar' ? `${main.text}: ${main.number}، ${main.of}.` : `${main.number} ${main.text}, ${main.of}.`, '', lang === 'ar' ? 'افحص جهازك:' : 'Check yours:', link || command].join('\n');
}
