// The portfolio assistant. It runs in the page: no server, no key, nothing sent or stored.
// Conversation lives in chat-talk.js, and a small neural network (chat-brain.js) works out what was meant.
// Every fact about Asemahle comes from the CV and this site. To teach it something, add a line to FACTS.
import { tidy, createBrain } from './chat-brain.js';
import { TALK, JOKES, FUN, RIDDLES, CAPITALS } from './chat-talk.js';

const LINK = {
    crew: ['theresidentcrew.com', 'https://theresidentcrew.com'], excel: ['excellencyacs.com', 'https://excellencyacs.com'],
    picker: ['See the code', 'https://github.com/TEARN1/CCBSA-Pickers-Accelerator'], ivory: ['See the code', 'https://github.com/TEARN1/Ivory-Park-Athletics-Club'],
    stock: ['See the code', 'https://github.com/TEARN1/Smart-Stock-Rotation-FEFO-Audit-Engine'], git: ['GitHub', 'https://github.com/TEARN1'],
    linked: ['LinkedIn', 'https://www.linkedin.com/in/asemahle-nkwali-5538731b8'], cv: ['Download the CV', 'Asemahle_Nkwali_IT_CV.pdf'],
    mail: ['Send an email', 'mailto:asemahlenkwali@gmail.com'], call: ['Call', 'tel:+27688203806'], game: ['Play the game', 'game.html'],
    projects: ['Go to projects', '#projects'], work: ['Go to experience', '#experience'], study: ['Go to education', '#education'], form: ['Go to the contact form', '#contact'],
};

// id: [words and phrases that point here, answer, links, questions to offer next]
export const FACTS = {
    who: ['who is asemahle|about asemahle|tell me about asemahle|about him|about her|about them|about yourself|introduce|summary|profile|background|bio|what does asemahle do|what do you do|nkwali|job title|current role', 'Asemahle Nkwali is a junior software developer from Ivory Park, Midrand, who came to code from planning, stock control and warehouse work at Coca-Cola Beverages South Africa. Two of the websites are live, and some of the tools were used on the job.', ['cv'], ['Show me the projects', 'Work experience', 'Why hire Asemahle?']],
    hire: ['why hire|why should we hire|why should i hire|hire|recruit|good fit|strengths|strength|strong points|best at|what makes different|unique|stand out|value|convince', 'Three reasons. Asemahle knows how people really use business systems, from working in SAP, Dynamics 365 and Blue Yonder. The tools got used: about 40 pickers learned product codes with one of them. And there is live work to look at today, not only certificates.', ['cv', 'mail'], ['Is Asemahle available?', 'What roles suit Asemahle?', 'Show me the projects']],
    weak: ['weakness|weaknesses|weak|improve|bad at|struggle|shortcoming', 'I won\'t guess at that, but the CV is open about two things: this is a junior developer, and Python and pandas are still being learned.', [], ['What are the strengths?', 'What is Asemahle studying now?']],
    roles: ['senior|senior developer|junior|junior developer|what role|roles|looking for|kind of job|type of job|position|positions|what work wanted|job looking|support role|vacancy|opportunity|internship|graduate programme|it support', 'The CV is aimed at junior software development, and IT and application support. The planning and stock background also suits supply chain systems work.', ['cv', 'mail'], ['Is Asemahle available?', 'What are the skills?']],
    available: ['available|availability|notice|notice period|start date|when can start|when can you start|when can he start|when can she start|when can they start|you start|start work|open to work|free to start|shifts|weekends|full time|part time|still working|currently working|unemployed|working now', 'Available immediately, and open to shifts and weekends.', ['mail', 'call'], ['Remote or on-site?', 'How do I get in touch?']],
    remote: ['remote|on site|onsite|hybrid|work from home|office|relocate|relocation|travel|move to', 'On-site in Gauteng, or remote. For relocation or travel, please ask Asemahle directly.', ['mail'], ['Where is Asemahle based?', 'Is Asemahle available?']],
    where: ['where|location|located|based|live|lives|address|city|town|midrand|gauteng|johannesburg|joburg|ivory park|south africa|country|from', 'Asemahle is in Ivory Park, Midrand, in Gauteng, South Africa.', [], ['Remote or on-site?', 'How do I get in touch?']],
    citizen: ['citizen|citizenship|work permit|permit|visa|nationality|id document|south african', 'Asemahle is a South African citizen.', [], ['Is Asemahle available?']],
    salary: ['salary|pay|rate|how much|cost|charge|price|fee|expectation|money|wage|budget|quote', 'Pay and prices aren\'t listed here. Please ask Asemahle directly, and say a little about the work.', ['mail', 'form'], ['Can Asemahle build my website?', 'Is Asemahle available?']],
    contact: ['contact|get in touch|reach|email|mail|phone|number|cell|whatsapp|call|talk to|speak to|message|interview|meeting|book', 'Email asemahlenkwali@gmail.com or call +27 68 820 3806. You can also use the form at the bottom of this page.', ['mail', 'call', 'form', 'linked'], ['Is Asemahle available?', 'Download the CV']],
    cv: ['cv|resume|curriculum vitae|curriculum|download|pdf', 'Here is the CV. It\'s one page.', ['cv'], ['Work experience', 'What are the skills?']],
    links: ['linkedin|github|social|social media|profile link|repo|repos|repository|source code|code', 'The code is on GitHub, and Asemahle is on LinkedIn too. A few projects are private.', ['git', 'linked'], ['Show me the projects']],
    refs: ['reference|references|referee|testimonial|recommendation', 'References are available on request.', ['mail'], ['Work experience']],
    work: ['experience|work experience|work history|job history|jobs|worked|career|employment|employer|employers|companies|company|previous job|last job|where worked|years experience|how long worked|how many years', 'About two and a half years, from May 2024 to October 2026:\n• RUC Planner, Compass Medical Waste Services (Sep to Oct 2026)\n• Supply Chain Learner in planning, stock and warehouse, Coca-Cola Beverages South Africa (May 2024 to Aug 2026)', ['work', 'cv'], ['What happened at Coca-Cola?', 'What is a RUC planner?', 'Which systems?']],
    coke: ['coke|coka cola|coka|coca cola|cocacola|ccbsa|beverages|bottling|bottle|learnership|learner', 'At Coca-Cola Beverages South Africa, Asemahle planned daily production for six bottling lines and balanced stock every day in Dynamics 365. Asemahle also built a picker training tool, an expiry tracker, and a planning tool that kept the team working during the move to Blue Yonder.', ['work'], ['Tell me about the picker tool', 'Tell me about production planning', 'What about stock control?']],
    compass: ['compass|medical waste|healthcare|hospital|clinic|ruc|ruc planner|a ruc planner|container|reusable container|supply planner|supply planning', 'RUC means reusable container. At Compass Medical Waste Services in Clayville, from September to October 2026, Asemahle planned daily container supply for about 300 healthcare sites, and captured sales orders and delivery notes in SAP.', ['work'], ['What happened at Coca-Cola?', 'Is Asemahle available?']],
    leave: ['why leave|why did you leave|why did he leave|why did she leave|why did they leave|why did asemahle leave|did you leave|why left|left coca|fired|retrenched|reason for leaving|why only two months|contract end', 'The dates are on the CV, but not the reasons. Please ask Asemahle.', ['mail'], ['Work experience']],
    plan: ['production planning|production plan|production planner|production|planner|planning|six lines|syrup|preform|preforms|shortage|shortages|substitute', 'Asemahle planned daily production for six high-volume bottling lines and balanced it with the syrup room. When preforms, caps or packaging ran short, Asemahle chose substitutes.', ['work'], ['Which systems?', 'What about stock control?']],
    stockwork: ['stock control|stock controller|stock work|inventory|variance|variances|stock count|stock take|cycle count|reconcile|balance stock', 'Every day, Asemahle balanced system stock against the stock on the floor in Dynamics 365, and traced each difference to its cause. Asemahle also built an expiry tracker that shows supervisors which stock to move first.', ['work'], ['What is FEFO?', 'Tell me about the stock rotation app']],
    warehouse: ['warehouse|warehousing|logistics|supply chain|forklift|dispatch|freight|picking|receiving|driver licence|licence|license', 'Asemahle worked in stock and warehouse at Coca-Cola, found dispatch bottlenecks to improve fleet loading, and holds an NQF 3 certificate in Freight Handling. The CV doesn\'t list a driving or forklift licence.', ['game', 'work'], ['Play the warehouse game', 'What about stock control?']],
    achieve: ['achievement|achievements|proud|proudest|biggest|impact|results|success|accomplish|best project|favourite project|favorite project', 'Tools that people used at work: the picker training tool helped about 40 pickers learn 136 product codes, and the planning tool kept the team working through a system change. Two websites are live as well.', ['projects'], ['Tell me about the picker tool', 'Tell me about The Resident Crew']],
    skills: ['skill|skils|skills|tech stack|stack|technology|technologies|programming languages|coding languages|what can asemahle do|frameworks|abilities|competencies|frontend|backend|fullstack|full stack|technical', 'Development: HTML, CSS, JavaScript, TypeScript, React, Next.js, React Native, Node.js.\nData: SQL, PostgreSQL (Supabase), SQLite. Learning Python and pandas.\nTools: Git, VS Code, Android Studio, Vercel, Claude Code, GitHub Copilot.\nBusiness systems: SAP, Dynamics 365, Blue Yonder, Outperform, Excel.', ['cv'], ['Which projects use React?', 'Which business systems?', 'Does Asemahle know Python?']],
    systems: ['business systems|which systems|erp|software used|workplace software|office', 'SAP for sales orders and delivery notes, MS Dynamics 365 for stock, Blue Yonder and Outperform for planning, and Excel.', ['work'], ['What happened at Coca-Cola?', 'What is SAP?']],
    aitools: ['ai tools|use ai|uses ai|artificial intelligence|genai|copilot|claude code|gemini|did ai build|ai write', 'Yes, openly. Asemahle codes with AI tools such as Claude Code and GitHub Copilot, and completed the WeThinkCode_ GenAI course for software engineers in 2026.', ['study'], ['How was this site made?', 'What are the skills?']],
    speak: ['languages|language|speak|spoken|xhosa|isixhosa|zulu|isizulu|sepedi|sesotho|setswana|swati|ndebele|xitsonga|tsonga|english|mother tongue', 'Nine languages: isiXhosa (home), English, isiZulu, Sepedi, Sesotho, Setswana, siSwati, isiNdebele and Xitsonga.', [], ['What are the skills?', 'Where is Asemahle based?']],
    study: ['education|study|studied|studies|qualification|qualifications|degree|university|college|school|matric|training|course|courses|certificate|certificates|certification|certifications|nqf|diploma', 'Training and certificates:\n• GenAI Course for Software Engineers, WeThinkCode_, 2026\n• Full Stack Development, FNB App Academy, 2025\n• Data Engineering on Azure, Microsoft, 2024\n• Four developer certificates, freeCodeCamp, 2023\n• National Certificates (NQF 3): Management, 2026, and Freight Handling, 2025\n• Matric\nThe CV doesn\'t list a university degree.', ['study'], ['What is Asemahle studying now?', 'What are the skills?']],
    now: ['studying now|learning now|currently learning|currently studying|in progress|oasis|virtual internship|data analytics|next step|future|goal|goals|five years', 'Asemahle is doing a Data Analytics virtual internship with Oasis Infobyte, until January 2027, and learning Python and pandas. For longer-term goals, please ask Asemahle.', ['study'], ['What are the qualifications?']],
    projects: ['project|projects|portfolio|apps|app|websites|built|made|created|work samples|examples|things built|developed', 'The main projects:\n• The Resident Crew (live)\n• Excellency (live)\n• Picker training tool, used at Coca-Cola\n• Ivory Park Athletics Club app\n• Stock rotation app\n• The Gruvs events app\nThere are smaller ones too.', ['projects', 'git'], ['Tell me about The Resident Crew', 'Tell me about Excellency', 'What are the smaller projects?']],
    crew: ['resident|resident crew|the resident crew|theresidentcrew|crew|rooms|rent|room to rent|safety alerts|community|roomy', 'The Resident Crew is a live community website, also on Android, with rooms to rent, safety alerts and local services. It\'s built with Next.js and TypeScript. An earlier version was called Roomy.', ['crew'], ['Tell me about Excellency', 'What is Next.js?']],
    excellency: ['excellency|excellencyacs|practise excel|practice excel|learn excel', 'Excellency is a live website where people practise Excel and workplace software by doing it. It\'s built with React and TypeScript.', ['excel'], ['Tell me about The Resident Crew', 'Which projects use React?']],
    picker: ['picker|pickers|pickers accelerator|picker tool|training tool|product codes|136', 'The picker training tool has five practice modes for 136 product codes. About 40 pickers at Coca-Cola used it. It\'s built with React and Tailwind CSS.', ['picker'], ['Tell me about the stock rotation app', 'Biggest achievement?']],
    ivory: ['athletic|athletics|athletics club|runner|runners|running|race|ivory park app|club', 'The Ivory Park Athletics Club app times runners and maps routes, even without a signal. It uses React, TypeScript and Node.js, and has over 200 automated tests.', ['ivory'], ['What are automated tests?', 'Show me the projects']],
    rotation: ['stock rotation|rotation|rotation app|expiry|expiring|expire|expired|expiry tracker|audit engine', 'The stock rotation app shows which expiring stock to check first, and logs each check. It uses React, Node.js and SQL. It grew from a real warehouse problem: old stock must leave first.', ['stock'], ['What is FEFO?', 'What about stock control?']],
    gruvs: ['gruv|gruvs|the gruvs|event|events|events app|party', 'The Gruvs helps people in South African cities find events that match their interests. It\'s a React Native app, and its code is private.', ['projects'], ['Show me the projects', 'Tell me about The Resident Crew']],
    small: ['smaller projects|small projects|other projects|earlier projects|old projects|mariclan|monyai|doctor|khulani|pre school|preschool|bull game|cypee|kpi dashboard|optimizer|nomimi', 'Smaller and earlier work: websites for Mariclan Logistics, Dr. T. Monyai and Khulani Pre-School, a browser arcade game (Bull Game 2025), CyPee Student Information, a logistics KPI dashboard, a tank and slot optimizer, and Nomimi AI, a Python experiment.', ['projects', 'git'], ['Show me the main projects']],
    react: ['use react|uses react|using react|react projects|which projects use|built with', 'React: the picker training tool, Excellency, the athletics club app and the stock rotation app. Next.js, which is built on React: The Resident Crew. React Native: The Gruvs.', ['projects'], ['Tell me about Excellency', 'What is React?']],
    build: ['build my|build me|make me a website|need a website|website for my|freelance|my business|client|develop for me|can asemahle build|work with me|collaborate', 'That\'s one to ask Asemahle directly. Say what you need and when. For examples, there are past websites for a trucking business, a doctor and a pre-school.', ['mail', 'form', 'projects'], ['What are the smaller projects?', 'How do I get in touch?']],
    site: ['this site|this website|this page|this portfolio|how made|how was this|how did you make|did you make the 3d|how did you make the 3d|3d|three js|threejs|animation|crate|the truck|scroll', 'This page is one story: a crate travels from the road, through a working warehouse, and out to its site. The 3D is drawn in your browser with Three.js. The sites and stock you see are examples.', ['game'], ['Play the warehouse game', 'Does Asemahle use AI tools?']],
    game: ['game|play|warehouse game|warehouse shift|simulator|simulation|how to play', 'Warehouse Shift is a 3D warehouse you can walk around. Take any of seven jobs, from picker to truck driver, and drive the forklift, with real weight and tipping. It plays best on a computer.', ['game'], ['How do I drive the forklift?', 'How was this site made?']],
    drive: ['drive the forklift|game controls|controls|keys|buttons to play', 'Walk or drive with W A S D or the arrow keys, and press E to get on. Then B for the belt, I for the engine and P for the parking brake. R lifts, F lowers, T and G tilt, and Space brakes. Phones get buttons on the screen.', ['game'], []],
    personal: ['age|how old|birthday|born|married|wife|husband|girlfriend|boyfriend|children|kids|religion|church|politics|vote|health|disability|gender|pronouns|race group|home address|id number|password|bank', 'That\'s private, so I don\'t have it. I can help with work, projects and skills.', [], ['What does Asemahle do?', 'How do I get in touch?']],
    hobby: ['hobby|hobbies|free time|interests|for fun|sport|music|food|favourite', 'The CV doesn\'t list hobbies, so I won\'t make any up. The projects do give hints: an app for a running club, an events app and two games.', ['projects'], ['Tell me about the athletics app', 'Play the warehouse game']],
    data: ['privacy|my data|do you save|store|recording|track me|is this private', 'Your questions stay in this page. They aren\'t sent anywhere, and they\'re gone when you close or reload it.', [], ['What can you answer?']],
};

const WORDS = {
    'crud': 'CRUD is create, read, update and delete: the four things most apps do with stored information.',   // plain meanings, and where Asemahle met them
    'fefo': 'FEFO means first expired, first out: the stock that expires soonest leaves first. Asemahle built two tools around it.', 'fifo': 'FIFO means first in, first out: the oldest stock leaves first.',
    'sap': 'SAP is software that big companies use to run orders, stock and money. Asemahle captured sales orders and delivery notes in it.', 'erp': 'ERP software runs a whole company in one system: orders, stock, buying and money. SAP and Dynamics 365 are examples.',
    'dynamics 365|dynamics|msd 365': 'Dynamics 365 is Microsoft\'s business software. Asemahle balanced stock in it every day.', 'blue yonder': 'Blue Yonder is supply chain planning software. Asemahle used it daily at Coca-Cola.', 'outperform': 'Outperform is planning software. Asemahle\'s team used it before moving to Blue Yonder.',
    'sku|product code': 'A SKU is the code for one exact product and size, used to count and pick it.', 'picking slip': 'A picking slip tells a picker what to fetch, how many, and from where.', 'cycle count': 'A cycle count checks a small part of the stock each day, instead of counting everything at once.', 'kpi': 'A KPI is a number that shows how well work is going, such as orders sent on time.',
    'pallet truck|ppt': 'A pallet truck slides its forks under a pallet and lifts it just enough to move it.', 'counterbalance|counterbalance forklift': 'A counterbalance forklift carries a heavy weight at the back, so the load in front doesn\'t tip it over.',
    'html': 'HTML is the structure of a web page: headings, text, pictures and links.', 'css': 'CSS sets how a web page looks: colours, sizes and layout.', 'javascript': 'JavaScript is the language that makes web pages do things. It\'s one of Asemahle\'s two main languages.', 'typescript': 'TypeScript is JavaScript with checks that catch mistakes early. It\'s one of Asemahle\'s two main languages.',
    'react': 'React is a tool for building web pages from reusable parts. Four of the main projects use it.', 'next.js|nextjs|next js': 'Next.js is a framework built on React that helps websites load quickly. The Resident Crew uses it.', 'react native': 'React Native builds phone apps with React. The Gruvs uses it.', 'node.js|nodejs|node': 'Node.js runs JavaScript on a server. The athletics club and stock rotation apps use it.',
    'sql': 'SQL is the language for asking questions of a database. The stock rotation app uses it.', 'postgresql|postgres|supabase|sqlite': 'These are databases: places where an app keeps its information. All are on Asemahle\'s CV.', 'database': 'A database is an organised store of information that an app can search and update.', 'api': 'An API is a way for one program to ask another for something.', 'git': 'Git keeps the history of code, so changes can be tracked and undone. GitHub is a website for sharing it.',
    'tailwind|tailwind css': 'Tailwind CSS is a set of ready-made styles for web pages. The picker training tool uses it.', 'automated tests|automated test|unit test': 'Automated tests are small programs that check an app still works after each change. The athletics club app has over 200.', 'frontend|front end': 'The frontend is the part of an app you see and touch.', 'backend|back end': 'The backend is the part you don\'t see: the server and the database.', 'cloud': 'The cloud means renting computers and storage over the internet.', 'vercel': 'Vercel is a service that puts websites online.',
    'genai|generative ai': 'Generative AI makes new text, code or pictures from what you ask.', 'machine learning': 'Machine learning finds patterns in examples, instead of following rules someone wrote.', 'nqf': 'The NQF is South Africa\'s framework for ranking qualifications by level. Level 4 is matric.', 'teta': 'TETA is South Africa\'s training authority for transport.',
};

const HAS = {   // asked "does Asemahle know ...?"
    'html|css|javascript|js': 'Yes. JavaScript is a main language, with HTML and CSS alongside it.', 'typescript|ts': 'Yes. TypeScript is one of the two main languages. It\'s in The Resident Crew, Excellency and the athletics club app.', 'react native': 'Yes. The Gruvs events app is built with it.', 'react': 'Yes. The picker tool, Excellency, the athletics club app and the stock rotation app all use React.', 'next.js|nextjs|next js|next': 'Yes. The Resident Crew is built with Next.js.', 'node.js|nodejs|node': 'Yes. It\'s in the athletics club app and the stock rotation app.',
    'sql|postgresql|postgres|supabase|sqlite|database|databases': 'Yes. The CV lists SQL, PostgreSQL (Supabase) and SQLite.', 'python|pandas': 'Still learning. There\'s one early Python experiment, Nomimi AI, and a data analytics internship under way.', 'azure': 'At course level: Microsoft training in Data Engineering on Azure, 2024.', 'git|github': 'Yes. The public code is on GitHub.', 'excel': 'Yes. Asemahle also built Excellency, a site where people practise it.', 'sap': 'Yes. Asemahle captured sales orders and delivery notes in SAP.', 'dynamics|dynamics 365|msd': 'Yes. It was used every day to balance stock.', 'blue yonder': 'Yes. It was used daily for planning at Coca-Cola.', 'tailwind': 'Yes. The picker training tool uses it.', 'three.js|three js|threejs|3d': 'Yes. The 3D on this page and the warehouse game use Three.js.', 'android|mobile': 'Yes. The Resident Crew is on Android, and The Gruvs uses React Native.', 'vercel': 'Yes. It\'s on the CV.', 'claude|copilot|gemini': 'Yes. Asemahle codes with AI tools.',
};
const NOT = ['java', 'c#', 'c++', 'php', 'laravel', 'wordpress', 'angular', 'vue', 'svelte', 'django', 'flask', 'ruby', 'rails', 'golang', 'rust', 'kotlin', 'swift', 'flutter', 'dart', 'docker', 'kubernetes', 'aws', 'google cloud', 'gcp', 'linux', 'mongodb', 'mysql', 'oracle', 'firebase', 'power bi', 'tableau', 'figma', 'photoshop', 'salesforce', 'selenium', 'cypress', 'jenkins', 'terraform', 'graphql', 'redux', 'unity', 'unreal', 'cobol', 'matlab', 'networking', 'cisco', 'cybersecurity', '.net', 'asp.net', 'spring', 'sharepoint', 'servicenow'];

const STOP = new Set('a an the is are was were be been do does did can could would should will of to in on at for and or but with by it its this that these those i you we they me my your our he him his she her their them there here have has had please just so um uh asemahle asemahles nkwali tell show give about what which who how when any some more know like want get let also really'.split(' '));
const clean = s => ' ' + s.toLowerCase().replace(/[’‘]/g, "'").replace(/'s\b/g, '').replace(/'/g, '').replace(/[-_/]/g, ' ').replace(/[^\p{L}\p{N}#+. ]/gu, ' ').replace(/\.(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
const stem = w => w.length > 4 ? w.replace(/ies$/, 'y').replace(/(ing|ed|es|s)$/, '') : w.replace(/s$/, '');
const has = (text, list) => list.split('|').find(p => text.includes(' ' + p + ' '));
// One slip of the finger, two in a long word
function near(a, b) {
    if (a === b) return true; const most = Math.min(a.length, b.length) > 7 ? 2 : 1;
    if (Math.min(a.length, b.length) < 5 || a[0] !== b[0] || Math.abs(a.length - b.length) > most) return false;
    let row = Array.from({ length: b.length + 1 }, (_, i) => i), before = [];
    for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) { next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1); } before = row; row = next; }
    return row[b.length] <= most;
}
const INDEX = Object.entries(FACTS).map(([id, [keys]]) => ({ id, keys: keys.split('|').map(k => ({ text: clean(k), words: clean(k).trim().split(' ').map(stem) })) }));
const KNOWN = [...new Set(INDEX.flatMap(f => f.keys.flatMap(k => k.words)))].filter(w => w.length > 4);

function best(text) {
    const words = text.trim().split(' ').map(stem).map(w => KNOWN.includes(w) ? w : KNOWN.find(k => near(w, k)) || w), joined = ' ' + words.join(' ') + ' ';
    return INDEX.map(({ id, keys }) => {
        let score = 0;
        for (const k of keys) {
            const real = k.words.filter(w => !STOP.has(w)).length || 0.6;
            if (text.includes(k.text) || joined.includes(' ' + k.words.join(' ') + ' ')) score = Math.max(score, 1 + real * 1.2 + (k.words.length > 1 ? 0.8 : 0) + Math.min(0.4, k.text.length / 60));
            else if (k.words.length > 1) { const hit = k.words.filter(w => !STOP.has(w) && words.includes(w)).length; if (hit > 1 && hit === k.words.filter(w => !STOP.has(w)).length) score = Math.max(score, 1.6 + hit * 0.8); }
        }
        const kinds = new Set(keys.filter(k => k.words.length === 1 && words.includes(k.words[0])).map(k => k.words[0])).size;
        return { id, score: score + Math.min(1, Math.max(0, kinds - 1) * 0.5) };
    }).sort((a, b) => b.score - a.score);
}

function sum(text) {   // sums only: numbers and + - * / ( ), read by hand, never run as code
    const s = text.toLowerCase().replace(/what( is|'s|s)|calculate|equals?|=|\?|how much is|,/g, ' ').replace(/plus/g, '+').replace(/minus/g, '-').replace(/times|multiplied by|(?<=\d)\s*x\s*(?=\d)/g, '*').replace(/divided by|over/g, '/').replace(/(\d+(?:\.\d+)?)\s*(?:%|percent) of/g, '$1/100*').replace(/\s+/g, '');
    if (!/^[\d.+\-*/()]+$/.test(s) || !/\d[+\-*/]/.test(s) || s.length > 60) return null;
    let i = 0; const atom = () => { if (s[i] === '-') { i++; return -atom(); } if (s[i] === '(') { i++; const v = plus(); if (s[i++] !== ')') throw 0; return v; } const m = /^\d+(\.\d+)?/.exec(s.slice(i)); if (!m) throw 0; i += m[0].length; return +m[0]; };
    const mul = () => { let v = atom(); while (s[i] === '*' || s[i] === '/') v = s[i++] === '*' ? v * atom() : v / atom(); return v; }, plus = () => { let v = mul(); while (s[i] === '+' || s[i] === '-') v = s[i++] === '+' ? v + mul() : v - mul(); return v; };
    try { const v = plus(); if (i !== s.length) return null; return Number.isFinite(v) ? `That's ${+v.toFixed(6)}.` : 'Nothing can be divided by zero.'; } catch { return null; }
}

const ALL = { ...FACTS };
for (const [id, [examples, replies, next, turn]] of Object.entries(TALK)) ALL[id] = [examples, replies, [], next, turn];
// What to offer when it is only half sure
const ASK = { who: 'What does Asemahle do?', hire: 'Why hire Asemahle?', roles: 'What roles suit Asemahle?', available: 'Is Asemahle available?', remote: 'Remote or on-site?', where: 'Where is Asemahle based?', salary: 'Salary expectations?', contact: 'How do I get in touch?', cv: 'Download the CV', refs: 'Are there references?', work: 'Work experience', coke: 'What happened at Coca-Cola?', compass: 'Tell me about Compass Medical', leave: 'Why did Asemahle leave?', plan: 'Tell me about production planning', stockwork: 'What about stock control?', achieve: 'Biggest achievement?', skills: 'What are the skills?', systems: 'Which business systems?', speak: 'Which languages?', study: 'What did Asemahle study?', now: 'What is Asemahle studying now?', projects: 'Show me the projects', crew: 'Tell me about The Resident Crew', excellency: 'Tell me about Excellency', picker: 'Tell me about the picker tool', build: 'Can Asemahle build my website?', site: 'How was this site made?', game: 'Play the game', drive: 'How do I drive the forklift?', joke: 'Tell me a joke', riddle: 'Give me a riddle', fact: 'Tell me something interesting', bot: 'Who are you?', brain: 'How do you work?', sitebug: 'Something is broken', recruiter: 'I\'m hiring' };
const EXACT = new Map(Object.entries(TALK).flatMap(([id, [examples]]) => examples.split('|').map(e => [tidy(e), id])));
const LINKS = { game: 'game', bored: 'game', bye: 'form', rude: 'mail', wrong: 'mail', recruiter: 'cv', interested: 'mail', sitebug: 'mail', goodperson: 'mail', roledev: 'cv', rolesupport: 'cv', rolechain: 'cv', dev: 'git', opinion: 'picker' };
const CRISIS = /\b(suicide|suicidal|kill my ?self|killing my ?self|end my life|want to die|dont want to live|dont want to be alive|no reason to live|better off dead|end it all|take my own life|hurt my ?self|self harm)\b/;
const NOT_NAMES = new Set('good fine well ok okay great here back looking just not so a an the from in at tired sad happy bored hungry sick sorry sure busy hiring interested trying asking new done lost confused working learning studying curious impressed very really too still going coming your his her asemahle nkwali also with on angry stressed ready excited serious joking kidding alone single married late early glad afraid worried nervous only currently testing checking browsing exploring leaving thinking having feeling doing it all always never'.split(' '));

export function createChat(brain = null, now = () => new Date()) {
    let last = null, name = '', turn = null, riddle = null, blank = 0; const used = {}, told = new Set();
    const next = (id, list) => { const i = used[id] = (used[id] ?? -1) + 1; return list[i % list.length]; };
    const from = id => {
        if (id === 'joke') return { ...say(id, next(id, JOKES), TALK.joke[2]), turn: { yes: 'joke', no: 'nothing' } };
        if (id === 'fact') return { ...say(id, next(id, FUN), TALK.fact[2]), turn: { yes: 'fact', no: 'nothing' } };
        if (id === 'riddle') { const q = next(id, RIDDLES); return { ...say(id, q[0], ['I give up']), riddle: q }; }
        const [, text, links, offers, then] = ALL[id], many = Array.isArray(text);
        return { id, text: many ? next(id, text) : text, links: [...links, ...(many && LINKS[id] ? [LINKS[id]] : [])].map(l => LINK[l]), next: offers, turn: then };
    };
    const say = (id, text, next = [], links = []) => ({ id, text, links: links.map(l => LINK[l]), next });
    function one(raw) {
        const maths = sum(raw); if (maths) return say('sum', maths);
        let text = clean(raw); const count = text.trim().split(' ').length; if (!text.trim()) return null;
        const plain = tidy(raw), exact = EXACT.get(plain);
        if (CRISIS.test(plain)) return say('crisis', 'I\'m really sorry you\'re feeling this way. I\'m only a small program, and you deserve a real person right now. In South Africa you can call the Suicide Crisis Helpline free, day or night, on 0800 567 567. In an emergency, call 112 from a cell phone. If you\'re somewhere else, please call your local emergency number, or go to someone you trust.');
        // The last thing I said may have been a riddle or a question
        const again = /^(another|another one|one more|again|next|more|another one please|one more please|give me another|give me another one|next one)$/.test(plain);
        if (again && ['joke', 'fact', 'riddle', 'advice', 'sing'].includes(last)) return from(last);
        if (/^(is|are) (it|this|that|they) (live|online|working|up|available|finished|real)\b/.test(plain) && ['crew', 'excellency', 'picker', 'ivory', 'rotation', 'gruvs', 'small'].includes(last)) return ['crew', 'excellency'].includes(last) ? { ...from(last), text: 'Yes, it\'s live. You can open it here:' } : { ...from(last), text: 'That one isn\'t marked as live on this site. The two live ones are The Resident Crew and Excellency.', next: ['Tell me about The Resident Crew', 'Tell me about Excellency'] };
        if (riddle) {
            const [, right, answer] = riddle, tries = riddle.tries || 0;
            if (/\b(give up|dont know|no idea|tell me|answer|idk|not sure)\b/.test(plain)) return say('riddle', `${answer}. Another one?`, ['Another riddle', 'Tell me a joke']);
            if (new RegExp(`\\b(${right})`).test(plain)) return say('riddle', `Yes! ${answer}. Well done. Another one?`, ['Another riddle', 'Tell me a joke']);
            if (count < 5 && !exact && !tries && best(text)[0].score < 2) { const retry = [...riddle]; retry.tries = 1; return { ...say('riddle', 'Good guess, but no. One more try?', ['I give up']), riddle: retry }; }
        }
        const called = /\b(?:my name is|my name s|call me|i am called|names)\s+([a-z]{2,20})\b/.exec(plain) || (count < 4 || /\b(?:hi|hello|hey|molo)\b/.test(plain)) && /\b(?:im|i am)\s+([a-z]{2,20})\b\s*$/.exec(plain) || last === 'botname' && count === 1 && !exact && best(text)[0].score < 2 && /^([a-z]{2,20})$/.exec(plain);
        if (called && !NOT_NAMES.has(called[1]) && !(exact && exact !== 'botname')) { name = called[1][0].toUpperCase() + called[1].slice(1); return say('name', `Nice to meet you, ${name}! What brings you here today?`, ['I\'m hiring', 'Just looking around', 'What does Asemahle do?']); }
        if (/\b(whats|what is|do you know|remember) my name\b|\bwho am i\b/.test(plain)) return say('name', name ? `You're ${name}. I remember, at least until you close this page.` : 'You haven\'t told me yet. What should I call you?');
        const capital = /\bcapital (?:city )?of (?:the )?([a-z ]+)$/.exec(plain); if (capital) { const c = CAPITALS[capital[1].trim()]; if (c) return say('capital', c.startsWith('three') ? `South Africa has ${c}.` : `The capital is ${c}.`, ['Tell me something interesting', 'What does Asemahle do?']); }
        if (/ (what|whats|tell me)?.*\b(time is it|the time|current time)\b/.test(text) && !/ (pass|kill|all|at|by) /.test(text)) return say('time', `It's ${now().toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' })} on your device.`);
        if (/\b(what|whats|which)( is)?( the| todays| today)? (date|day)\b|\btodays date\b/.test(text) && !has(text, 'start date')) return say('date', `Today is ${now().toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.`);
        if (/^(yes|yeah|yep|yebo|ja|sure|sure thing|yes please|please do|why not|ok|okay|go ahead|of course|ewe|yes show me|yes pick for me|absolutely)$/.test(plain) && turn?.yes) return from(turn.yes);
        if (/^(no|nope|nah|no thanks|no thank you|not really|hayi|cha|nee|not now)$/.test(plain) && turn?.no) return from(turn.no);
        // Follow-ups lean on the last answer
        if (last && count < 7) {
            if (has(text, 'link|url|see it|open it|visit it|where can i see it|show me it|the link') && ALL[last]?.[2].length) return { ...from(last), text: 'Here you go:' };
            if (/^ (yes|yeah|yep|sure|ok|okay|go on|more|tell me more|and|continue|what else|anything else|please do|ja|yebo|ewe) $/.test(text)) { const q = [...(ALL[last]?.[3] || []), 'Show me the projects', 'Work experience', 'What are the skills?', 'Play the game', 'Tell me something interesting'].find(x => !told.has(best(clean(x))[0].id) && !told.has(EXACT.get(tidy(x)))); if (q) return one(q); return from('fact'); }
            if (/^ (no|nope|nah|no thanks|no thank you|hayi|cha) $/.test(text)) return from('nothing');
        }
        if (exact) return from(exact);
        const about = / (asemahle|he|she|they|him|her|them|you) /.test(text);
        // "What is FEFO?"
        const means = /\b(what is|whats|what are|what does|define|meaning|mean|means|explain|stand for)\b/.test(text);
        if (means && !/ (asemahle|he|she|they|his|her|their|your|you) /.test(text)) { const w = Object.keys(WORDS).filter(k => has(text, k)).sort((a, b) => b.length - a.length)[0]; if (w) return say('word', WORDS[w], ['What are the skills?', 'Show me the projects']); }
        // "Does Asemahle know Java?"
        text = text.replace(/ next (week|month|year|time|monday|tuesday|wednesday|thursday|friday|day)\b/g, ' soon');
        const no = NOT.find(n => text.includes(' ' + n + ' ')), yes = Object.keys(HAS).filter(k => has(text, k)).sort((a, b) => (has(text, b).length - has(text, a).length))[0];
        const asks = / (know|knows|use|used|uses|using|work with|worked with|familiar|good at|experience|experienced|code in|write|writes|can|proficient|skilled|have|has|done) /.test(text);
        if (no && (asks || about || count < 4)) return say('not', `The CV doesn't list ${raw.match(new RegExp(no.replace(/[.+#*]/g, '\\$&'), 'i'))?.[0] || no}. The main skills are JavaScript, TypeScript, React, Next.js, Node.js and SQL.`, ['What are the skills?', 'What is Asemahle learning now?'], ['mail']);
        const [top, second] = best(text);
        if (yes && (asks || about || count < 3) && !(top.score > 4.2 && !['skills', 'links', 'work', 'aitools', 'study', 'react'].includes(top.id)) && !has(text, 'which|projects|project|how')) return say('has', HAS[yes], ['Which projects use React?', 'What are the skills?']);
        // Two opinions: the key words, and the network
        const guess = brain ? brain(raw) : { id: 'unknown', sure: 0 }, known = guess.id !== 'unknown';
        // People also talk about themselves: then a lone key word like "work" means nothing about Asemahle
        const own = /^(ugh |oh |well |so |and |but |hey |hi |honestly |yes |no |ok |okay )*(i|im|ive|id|my|we|were|our)\b/.test(plain) && !/\b(asemahle|asemahles|he|she|him|her|his|their|cv|resume|contact|email|website|app)\b/.test(plain) || / me (completely|today|yesterday)|\b(my|mine)\b/.test(plain) && !about;
        if (known && guess.id === top.id && top.score >= 1) return from(guess.id);
        if (known && guess.sure > (own ? 0.35 : top.score >= 3.5 ? 0.75 : 0.5)) return from(guess.id);
        if (own && !/^(i|we) (want|need|would like|wanna)\b/.test(plain)) return say('listen', next('listen', ['Thanks for telling me. I may not follow every detail, but I\'m listening. How do you feel about it?', 'I see. Tell me a bit more?', 'Got it. And what happened next?', 'That\'s your story, and I like hearing it. Shall we carry on, or look at the portfolio?']), ['Tell me something interesting', 'Show me around']);
        if (top.score >= 2 && !(guess.id === 'unknown' && guess.sure > 0.8 && top.score < 2.8 && !about)) return from(top.id);
        if (known && guess.sure > 0.3) return from(guess.id);
        // Half an idea: ask, as a person would
        const maybe = [guess, ...(guess.others || [])].filter(g => ASK[g.id] && g.sure > 0.08).slice(0, 3); if (maybe.length && (about || maybe[0].sure > 0.2)) return say('ask', next('ask', ['I want to get this right. Did you mean one of these?', 'I\'m not quite sure what you mean. Is it one of these?']), maybe.map(g => ASK[g.id]));
        const w = Object.keys(WORDS).find(k => has(text, k)); if (w) return say('word', WORDS[w], ['What are the skills?']);
        return null;
    }
    return function reply(raw) {
        raw = raw.slice(0, 400);
        const a = answer(raw); last = a.id.split(',').at(-1); told.add(last); turn = a.turn || null; riddle = a.riddle || null; blank = a.id === 'unknown' ? blank + 1 : 0;
        if (name && !a.id.includes('name') && !a.id.includes('crisis') && ['thanks', 'bye', 'hello', 'glad', 'back'].includes(a.id)) a.text = a.text.replace(/^([^.!?,]+)([.!?,])/, `$1, ${name}$2`);
        return a;
    };
    function answer(raw) {
        const parts = raw.split(/\?+\s*|\n+|(?<=[a-z]{2})[.!]+\s+/i).map(s => s.trim()).filter(Boolean).slice(0, 4), found = [];
        for (const part of parts) { const a = one(part); if (a && !found.some(f => f.text === a.text)) found.push(a); }
        const small = new Set(['hello', 'morning', 'afternoon', 'evening', 'how', 'thanks', 'molo', 'sawubona', 'nice', 'agree', 'sorry', 'fine', 'really']);
        const real = found.length > 1 ? found.filter(f => !small.has(f.id)) : found, use = (real.length ? real : found.slice(-1)).slice(0, 3);
        const opener = real.length && real.length < found.length ? { how: 'I\'m well, thanks! ', fine: 'Glad to hear it! ', thanks: 'You\'re welcome! ', sorry: 'No harm done! ', nice: 'Thank you! ' }[found[0].id] || (['hello', 'morning', 'afternoon', 'evening', 'molo', 'sawubona'].includes(found[0].id) ? 'Hi! ' : '') : '';
        if (!use.length) return { id: 'unknown', text: blank ? 'I\'m stuck on that one too. Asemahle can answer you directly, or you can pick one of these.' : next('unknown', ['I don\'t know that one, and I won\'t guess. I\'m best on Asemahle\'s work, projects and skills, but I\'m happy to just chat too. What are you curious about?', 'That\'s outside my little world, I\'m afraid. Ask me about Asemahle, warehouses or code, or ask for a riddle.', 'Hmm, I didn\'t catch that. Could you say it another way?']), links: blank ? [LINK.mail, LINK.form] : [], next: ['What does Asemahle do?', 'Show me the projects', 'Tell me something interesting'] };
        const links = [...new Map(use.flatMap(a => a.links).map(l => [l[1], l])).values()].slice(0, 4);
        return { id: use.map(a => a.id).join(), text: opener + use.map(a => a.text).join('\n\n'), links, next: use.at(-1).next, turn: use.at(-1).turn, riddle: use.at(-1).riddle };
    }
}

export function initChatbot() {
    const $ = id => document.getElementById(id), btn = $('chatbot-btn'), win = $('chat-window'), input = $('chat-input'), list = $('chat-messages'), reply = createChat(s => brain ? brain(s) : { id: 'unknown', sure: 0 });
    let brain = null, ready = null; const wake = () => ready ||= import('./chat-weights.js').then(m => { brain = createBrain(m.default); }).catch(() => {});
    btn.addEventListener('pointerenter', wake, { once: true });
    const open = on => { win.classList.toggle('open', on); win.inert = !on; btn.setAttribute('aria-expanded', on); if (on) { wake(); if (matchMedia('(hover: hover)').matches) input.focus({ preventScroll: true }); } else if (document.activeElement === document.body || win.contains(document.activeElement)) btn.focus({ preventScroll: true }); };
    const add = (kind, text) => { const d = document.createElement('div'); d.className = `chat-msg ${kind}`; d.textContent = text; list.append(d); return d; };
    const show = d => { list.scrollTop = d.offsetHeight > list.clientHeight - 60 ? d.offsetTop - list.offsetTop - 8 : list.scrollHeight; };
    const offers = questions => { list.querySelectorAll('.chat-next').forEach(e => e.remove()); if (!questions.length) return; const box = document.createElement('div'); box.className = 'chat-next'; for (const q of questions) { const b = document.createElement('button'); b.type = 'button'; b.textContent = q; b.addEventListener('click', () => ask(q)); box.append(b); } list.append(box); };
    function ask(text) {
        text = text.trim(); if (!text) return; add('user', text); offers([]); input.value = '';
        const dots = add('bot chat-dots', '…'); dots.setAttribute('aria-hidden', 'true'); show(dots);
        Promise.all([Promise.race([wake(), new Promise(r => setTimeout(r, 2500))]), new Promise(r => setTimeout(r, 450))]).then(() => {
            const a = reply(text); dots.remove(); const d = add('bot', a.text);
            if (a.links.length) { const row = document.createElement('div'); row.className = 'chat-links'; for (const [name, href] of a.links) { const l = document.createElement('a'); l.textContent = name; l.href = href; if (/^https/.test(href)) { l.target = '_blank'; l.rel = 'noopener noreferrer'; } if (href.endsWith('.pdf')) l.download = ''; if (href[0] === '#') l.addEventListener('click', () => innerWidth <= 1000 && open(false)); row.append(l); } d.append(row); }
            offers(a.next); show(d);
        });
    }
    btn.addEventListener('click', () => open(!win.classList.contains('open'))); $('close-chat').addEventListener('click', () => open(false));
    win.addEventListener('keydown', e => { if (e.key === 'Escape') open(false); });
    $('chat-send').addEventListener('click', () => ask(input.value)); input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) ask(input.value); });
    offers(['How are you?', 'What does Asemahle do?', 'Show me the projects', 'I\'m hiring']); open(false);
}
