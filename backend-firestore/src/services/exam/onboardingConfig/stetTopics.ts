/**
 * Bihar STET topics, from the subject syllabi BSEB issued for STET 2023 (PDFs made on 22 to 25 August
 * 2023, one per subject). BSEB's own site no longer serves them, so they were read from a coaching
 * site's copies on 29 December 2026. The papers of 2025 and 2026 follow the same units.
 * Unit names are shortened for the screen. Nothing is added that the syllabus doesn't list.
 */
export const STET_ART_OF_TEACHING = [
  'Teaching and Learning', 'Teaching and Instructional Objectives', 'Teaching Methods', 'Lesson Plans', 'Microteaching and Instructional Analysis', 'Classroom Ecosystem',
  'Textbook and Library', 'Qualities of a Teacher', 'Evaluation and Assessment', 'Curriculum', 'Factors Affecting Teaching and Learning', 'Teaching Aids and Hands-on Learning',
];
export const STET_OTHER_SKILLS = ['General Knowledge', 'Environmental Science', 'Mathematical Aptitude', 'Logical Reasoning'];

const URDU = ['Words and Parts of Speech', 'Sentence Types', 'Prefixes and Suffixes', 'Synonyms and Antonyms', 'Proverbs', 'Singular and Plural', 'Terms of the Ghazal', 'Forms of Poetry', 'Letter and Essay Writing'];
const BANGLA = ['Short Stories', 'Essays', 'Chhanda and Alankar', 'Medieval Poetry', 'Modern Poetry', 'Drama', 'Novels', 'Michael Madhusudan Dutt', 'Bankimchandra', 'Rabindranath Tagore', 'Sharatchandra'];
const MAITHILI = ['कथा साहित्य', 'उपन्यास साहित्य', 'आरम्भिक एवं मध्यकालीन काव्य', 'गद्य साहित्य', 'मैथिली नाटक', 'भाषाविज्ञान', 'मैथिली साहित्यक इतिहास', 'आधुनिक मैथिली काव्य', 'काव्यशास्त्र', 'आधारभूत भाषा'];
const SANSKRIT = [
  'लघुसिद्धान्तकौमुदी: संज्ञा, सन्धि और समास', 'रामायण, महाभारत और पुराण', 'संस्कृत साहित्य का इतिहास', 'पद्य: मेघदूतम्, रघुवंशम्, किरातार्जुनीयम्', 'कारक और वाच्य परिवर्तन',
  'गद्य: कादम्बरी और शिवराजविजय', 'नाटक: अभिज्ञानशाकुन्तलम् और स्वप्नवासवदत्तम्', 'ऋग्वेद के सूक्त और कठोपनिषद्', 'शब्द रूप और धातु रूप', 'वैदिक साहित्य का इतिहास', 'काव्यदीपिका', 'अलंकार और छन्द',
];
const ARABIC = ['Kinds of Arabic Poetry', 'Classical Poetry', 'Arabic Prose and Its History', 'Prose of the Islamic and Abbasid Periods', 'History of Arabic Literature', 'Contribution of Indian Scholars', 'Abbasid and Modern Poetry', 'Modern Prose', 'Arabic Grammar', 'Rhetoric', 'Early History of Islam', 'Translation'];
const PERSIAN = ['Samanid and Ghaznavid Literature', 'Seljuk Poetry and Prose', 'Mongol and Timurid Literature', 'Hafiz, Saadi and Rumi', 'Persian Poets of India', 'Persian Histories of India', 'Modern Poetry', 'Modern Prose', 'History of Islam', 'Literary Forms', 'Persian Grammar'];
const BHOJPURI = ['भोजपुरी साहित्य का इतिहास', 'अन्य क्षेत्रीय भाषा साहित्य', 'भारतीय काव्यशास्त्र', 'पाश्चात्य काव्यशास्त्र', 'आलोचना साहित्य', 'प्रयोजनमूलक भोजपुरी', 'लोक साहित्य', 'कहानी, निबन्ध और उपन्यास', 'भोजपुरी नाटक', 'आधुनिक काव्य', 'भाषा का इतिहास', 'व्याकरण'];
const MUSIC = ['Naad, Shruti, Swar and Saptak', 'Raag Classification', 'Prabandh, Ragalap and Vaggeyakar', 'Gharanas and Vocal Styles', 'Vedic Music', 'Hindustani and Carnatic Systems', 'Musical Terms', 'Instruments and Vrind Vadan', 'Western Notation and Harmony', 'Lives of Musicians', 'Musical Treatises', 'Study of Raags', 'Taal and Layakari', 'Folk Music'];

/** Paper I: Classes 9 and 10. */
export const STET_PAPER_1 = {
  hindi: ['संधि', 'समास', 'संक्षेपण', 'पारिभाषिक एवं तकनीकी शब्द', 'मुहावरे और लोकोक्तियाँ', 'वाक्य-प्रयोग और वाक्य-शुद्धि', 'पदबंध', 'वाच्य और वाक्य-प्रकार', 'शब्द-शक्ति', 'अलंकार', 'छंद', 'काव्य-गुण और रस'],
  urdu: URDU, bangla: BANGLA, maithili: MAITHILI, sanskrit: SANSKRIT, arabic: ARABIC, persian: PERSIAN, bhojpuri: BHOJPURI,
  english: ['Sequence of Tenses', 'Reported Speech', 'Non-finites', 'Passive Voice', 'Punctuation', 'Prepositions', 'Synthesis and Cohesive Devices', 'Phrases and Idioms', 'Conditional Clauses', 'Subject-Verb Agreement'],
  maths: ['Real Numbers', 'Polynomials', 'Linear and Quadratic Equations', 'Arithmetic Progressions', 'Commercial Mathematics', 'Coordinate Geometry', 'Geometry', 'Mensuration', 'Statistics', 'Trigonometry'],
  science: [
    'Matter, Atoms and Mole Concept', 'Diversity in Living Organisms', 'Cells and Tissues', 'Health and Disease', 'Motion, Force and Gravitation', 'Work, Energy and Power', 'Sound', 'Natural Resources and Environment', 'Acids, Bases, Salts and Reactions',
    'Metals and Carbon Compounds', 'Classification of Elements', 'Life Processes', 'Reproduction, Heredity and Evolution', 'Electric Current and Magnetism', 'Light', 'Sources of Energy',
  ],
  social: [
    'Revolutions and World Wars', 'Nazism, Socialism and Communism', 'Nationalism in Europe and Indo-China', 'Nationalism in India', 'Tribal and Peasant Societies', 'Industry, Cities and Trade', 'Press and Culture', 'Geography of India',
    'Neighbouring Countries and Map Study', 'Resources and Industries', 'Transport, Communication and Trade', 'Geography of Bihar', 'Constitution and Elections', 'Institutions and Democratic Rights', 'Power Sharing and Outcomes of Democracy',
  ],
  pe: ['Trends and Careers in Physical Education', 'Olympic Value Education', 'Yoga and Lifestyle Diseases', 'Sports for Children With Special Needs', 'Fitness, Wellness and Nutrition', 'Tests and Measurement', 'Anatomy, Physiology and Injuries', 'Kinesiology and Biomechanics', 'Sports Psychology', 'Training and Doping', 'Children and Women in Sports'],
  music: MUSIC,
  arts: ['Meaning of Art and Painting', 'Sculpture and Architecture', 'Printmaking', 'Applied Art', 'History of Indian Art', 'History of World Art', 'Design and Technique', 'Photography', 'Aesthetics and Indian Iconography', 'Elements and Principles of Art', 'Folk Art, Tribal Art and Craft', 'Contemporary Trends', 'Artists, Books and Museums', 'Art Institutions and Exhibitions'],
  dance: ['Dance Terms', 'History of Kathak', 'Gharanas of Kathak', 'Taal and Notation', 'Naad, Swar and Raag', 'Bharatanatyam and Mudras', 'Kathakali, Manipuri and Kuchipudi', 'Rasa and Abhinaya', 'Lives of Dancers', 'Costume and Performance', 'Folk Dance', 'Stagecraft'],
};

/** Paper II: Classes 11 and 12. */
export const STET_PAPER_2 = {
  hindi: [
    'काल-विभाजन और नामकरण', 'आदिकाल, भक्तिकाल और रीतिकाल', 'आधुनिक काल', 'गद्य की विधाएँ', 'चयनित कहानियाँ', 'चयनित उपन्यास', 'चयनित नाटक', 'चयनित निबंध', 'चयनित कवि और कविताएँ', 'काव्यशास्त्र', 'व्याकरण',
    'पत्र-पत्रिकाएँ और पुरस्कृत रचनाएँ', 'राजभाषा और राष्ट्रभाषा',
  ],
  urdu: URDU, bangla: BANGLA, maithili: MAITHILI, sanskrit: SANSKRIT, arabic: ARABIC, persian: PERSIAN, bhojpuri: BHOJPURI, music: MUSIC,
  english: ['British Poetry', 'British Drama', 'British Prose and Fiction', 'British Literary Criticism', 'Indian Poetry', 'Indian Drama', 'Indian Prose and Fiction', 'American Literature', 'Postcolonial Literature', 'Language and Linguistics', 'Grammar and Vocabulary', 'Literary Terms', 'English Language Teaching'],
  magahi: ['मगही साहित्य का इतिहास', 'प्रबंध काव्य और गीतिकाव्य', 'नई मगही कविता', 'उपन्यास और कहानी', 'नाट्य साहित्य', 'सिद्ध और भक्ति साहित्य', 'निबंध और अन्य गद्य विधाएँ', 'पत्रकारिता', 'मगही भाषा का विकास', 'भाषा विज्ञान', 'काव्यशास्त्र', 'व्याकरण'],
  pali: ['Pali Language and Its Development', 'Word and Verb Forms', 'Vinaya Pitaka', 'Sutta Pitaka', 'Abhidhamma Pitaka', 'Non-canonical Literature', 'Pali Poetry', 'Commentaries', 'Edicts of Ashoka', 'Chronicles', 'Buddhist Councils', 'Cases in Pali'],
  prakrit: ['Prescribed Prakrit Texts', 'Prakrit Poetry', 'Grammar', 'Translation', 'Ardhamagadhi and Shauraseni Agamas', 'Edicts of Ashoka', 'Origin and Importance of Prakrit', 'Prakrit and Other Indian Languages', 'Kinds of Prakrit'],
  maths: ['Algebra', 'Number Theory', 'Calculus and Analytical Geometry', 'Real Analysis', 'Ordinary Differential Equations', 'Partial Differential Equations', 'Abstract Algebra', 'Linear Algebra', 'Multivariate Calculus', 'Complex Analysis', 'Metric Spaces', 'Mechanics and Vectors', 'Numerical Methods', 'Linear Programming', 'Attraction, Potential and Hydrostatics', 'Probability and Statistics'],
  physics: ['Mechanics', 'Properties of Bulk Matter', 'Heat and Thermodynamics', 'Oscillations and Waves', 'Electrostatics and Magnetostatics', 'Electromagnetic Theory', 'Electric Circuits', 'Optics', 'Modern Physics', 'Electronics and Communication'],
  chemistry: [
    'Gaseous and Solid States', 'Chemical Kinetics and Catalysis', 'Colligative Properties', 'Thermodynamics', 'Chemical and Phase Equilibrium', 'Electrochemistry', 'Atomic Structure and Periodic Properties', 'Chemical Bonding', 's- and p-Block Elements',
    'Transition Elements and Coordination Compounds', 'Acids and Bases', 'Organic Structure and Mechanisms', 'Stereochemistry', 'Hydrocarbons and Arenes', 'Halides and Oxygen Compounds', 'Nitrogen, Organometallic and Heterocyclic Compounds', 'Biomolecules, Fats, Polymers and Dyes', 'Environmental and Bioinorganic Chemistry',
  ],
  botany: ['General Biology and Microbiology', 'Mycology and Plant Pathology', 'Algae, Lichens and Bryophytes', 'Pteridophytes and Gymnosperms', 'Taxonomy', 'Anatomy', 'Embryology', 'Economic Botany', 'Biodiversity', 'Cell Biology', 'Cytogenetics and Plant Breeding', 'Ecology', 'Plant Physiology and Biochemistry', 'Molecular Biology', 'Plant Biotechnology'],
  zoology: ['Non-Chordates', 'Chordates', 'Ecology', 'Animal Physiology', 'Control and Coordination', 'Biochemistry', 'Cell Biology', 'Genetics', 'Molecular Biology', 'Developmental Biology', 'Immunology', 'Evolutionary Biology', 'Health and Disease', 'Biotechnology', 'Wildlife Conservation'],
  history: ['Harappan Civilisation', 'The Mauryan Age', 'Renaissance', 'Industrial Revolution', 'Harshavardhana', 'The Cholas', 'French Revolution', 'Second World War', 'Delhi Sultanate, 1206 to 1290', 'Akbar', 'Battles of Plassey and Buxar', 'Revolt of 1857', 'Indian National Congress and Early Nationalism', 'Non-Cooperation and Civil Disobedience', 'Independence and Partition'],
  geography: ['Physical Geography', 'Climatology and Oceanography', 'Resource and Economic Geography', 'Human Geography', 'Geographical Thought', 'Environmental Geography', 'Remote Sensing and GIS', 'Population Geography', 'Geography of Asia', 'Geography of India', 'Geography of Bihar'],
  polity: [
    'Political Theory', 'State and Democracy', 'Constitution of India', 'Government and Political Process', 'Dynamics of Indian Politics', 'Comparative Politics', 'Comparative Government', 'Public Administration', 'Administrative Law', 'Local Self-Government',
    'Indian Political Thought', 'Western Political Thought', 'International Politics', 'Contemporary Global Issues',
  ],
  sociology: [
    'Scientific Study of Society', 'Pioneers of Sociology', 'Social Structure', 'Stratification and Mobility', 'Caste System', 'Family, Marriage and Kinship', 'Formal Organisation', 'Economic Systems', 'Political Systems', 'Education', 'Religion', 'Social Change and Development',
    'Indian Society', 'Tribal Societies', 'Population Dynamics',
  ],
  economics: ['Demand, Supply and Costs', 'Market Forms', 'Factor Pricing', 'National Income and Employment', 'Money and Banking', 'Public Economics', 'Indian Tax System and Public Finance', 'Economic Growth and Development', 'Economic Planning', 'International Economics', 'Indian Economy', 'Economy of Bihar', 'Quantitative Methods'],
  philosophy: ['Indian Philosophy', 'Contemporary Indian Philosophy', 'Western Philosophy', 'General Concepts of Philosophy', 'Ethics', 'Philosophy of Religion', 'Social and Political Philosophy', 'Logic'],
  psychology: [
    'Methods, Perception and Attention', 'Learning and Memory', 'Motivation and Emotion', 'Thinking and Intelligence', 'Personality and Stress', 'Psychological Disorders', 'Developmental Disorders', 'Nervous System and Glands', 'Social Psychology', 'Groups, Leadership and Attitudes',
    'Industrial Psychology', 'Clinical Psychology', 'Educational Psychology', 'Research Methods', 'Statistics',
  ],
  homescience: ['Food Science', 'Nutrition', 'Child Development', 'Dietetics', 'Family Resource Management', 'Clothing and Textiles', 'Child Psychology', 'Communication and Extension Education', 'Family Dynamics'],
  commerce: ['Financial Accounting', 'Auditing', 'Business Law', 'Corporate Accounting', 'Cost Accounting', 'Management Accounting', 'Income Tax and GST', 'Business Mathematics and Statistics'],
  computer: [
    'Digital Logic', 'Computer Organisation and Architecture', 'Programming and Data Structures', 'Algorithms', 'Operating Systems', 'Database Management Systems', 'Computer Networks', 'Software Engineering', 'Object-Oriented Programming', 'Web Application Development',
    'Theory of Computation', 'Internet of Things', 'Artificial Intelligence', 'E-Commerce', 'Multimedia',
  ],
  agriculture: ['Ecology and Crop Environment', 'Agro-climatic Zones of Bihar', 'Forestry', 'Weeds', 'Soils and Plant Nutrients', 'Soil Conservation and Irrigation', 'Agricultural Marketing', 'Agricultural Extension', 'Plant Breeding', 'Heredity and Variation', 'Crop Varieties in Bihar', 'Seed Technology', 'Fruits and Vegetables', 'Storage Pests'],
};
