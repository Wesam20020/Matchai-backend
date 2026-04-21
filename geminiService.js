const OpenAI = require('openai');

const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

const ALLOWED_MAJORS = [
  'Computer Science',
  'Medicine',
  'Business Administration',
  'Fine Arts',
  'Engineering',
  'UI/UX Design',
  'Communications',
  'Product Design',
  'Business Management',
  'Economics',
  'Marketing',
  'Biology',
  'Data Science',
  'Research Sciences',
  'Education',
  'Psychology',
  'Social Work',
  'Software Engineering',
  'Emergency Medicine',
  'Accounting',
  'Entrepreneurship'
];

const FALLBACK_QUESTIONS = [
  {
    questionText: 'Which activity sounds most enjoyable to you?',
    category: 'Interests',
    questionType: 'multiple-choice',
    options: [
      { optionText: 'Building apps or solving technical problems', score: 2, targetMajor: 'Computer Science' },
      { optionText: 'Helping patients and learning about the human body', score: 2, targetMajor: 'Medicine' },
      { optionText: 'Planning teams and improving business performance', score: 2, targetMajor: 'Business Administration' },
      { optionText: 'Creating visuals, illustrations, or digital concepts', score: 2, targetMajor: 'UI/UX Design' }
    ]
  },
  {
    questionText: 'Which school subject usually feels strongest for you?',
    category: 'Skills',
    questionType: 'multiple-choice',
    options: [
      { optionText: 'Mathematics and logical reasoning', score: 2, targetMajor: 'Engineering' },
      { optionText: 'Biology and life sciences', score: 2, targetMajor: 'Medicine' },
      { optionText: 'Economics and business studies', score: 2, targetMajor: 'Economics' },
      { optionText: 'Art, media, or design', score: 2, targetMajor: 'Fine Arts' }
    ]
  },
  {
    questionText: 'How do you prefer to solve a problem?',
    category: 'Work Style',
    questionType: 'multiple-choice',
    options: [
      { optionText: 'By analyzing data and testing solutions', score: 2, targetMajor: 'Data Science' },
      { optionText: 'By discussing it with people and understanding emotions', score: 2, targetMajor: 'Psychology' },
      { optionText: 'By organizing tasks and assigning roles', score: 2, targetMajor: 'Business Management' },
      { optionText: 'By creating a new visual or creative concept', score: 2, targetMajor: 'Product Design' }
    ]
  },
  {
    questionText: 'I enjoy understanding how systems, machines, or software work.',
    category: 'Interests',
    questionType: 'likert',
    options: [
      { optionText: 'Strongly Disagree', score: 0, targetMajor: 'Fine Arts' },
      { optionText: 'Disagree', score: 1, targetMajor: 'Communications' },
      { optionText: 'Neutral', score: 2, targetMajor: 'Engineering' },
      { optionText: 'Agree', score: 3, targetMajor: 'Computer Science' },
      { optionText: 'Strongly Agree', score: 4, targetMajor: 'Software Engineering' }
    ]
  },
  {
    questionText: 'Which future sounds more exciting to you?',
    category: 'Future Goals',
    questionType: 'multiple-choice',
    options: [
      { optionText: 'Launching a startup or building products', score: 2, targetMajor: 'Entrepreneurship' },
      { optionText: 'Working in hospitals or health care', score: 2, targetMajor: 'Medicine' },
      { optionText: 'Leading a company or department', score: 2, targetMajor: 'Business Administration' },
      { optionText: 'Working in research labs or analytics teams', score: 2, targetMajor: 'Research Sciences' }
    ]
  },
  {
    questionText: 'I feel comfortable spending long periods focused on one hard task.',
    category: 'Skills',
    questionType: 'likert',
    options: [
      { optionText: 'Strongly Disagree', score: 0, targetMajor: 'Marketing' },
      { optionText: 'Disagree', score: 1, targetMajor: 'Communications' },
      { optionText: 'Neutral', score: 2, targetMajor: 'Engineering' },
      { optionText: 'Agree', score: 3, targetMajor: 'Data Science' },
      { optionText: 'Strongly Agree', score: 4, targetMajor: 'Computer Science' }
    ]
  },
  {
    questionText: 'Which environment would you rather work in?',
    category: 'Work Style',
    questionType: 'multiple-choice',
    options: [
      { optionText: 'A software company or tech lab', score: 2, targetMajor: 'Software Engineering' },
      { optionText: 'A hospital or clinic', score: 2, targetMajor: 'Medicine' },
      { optionText: 'A business office or strategy team', score: 2, targetMajor: 'Business Management' },
      { optionText: 'A creative studio or design agency', score: 2, targetMajor: 'UI/UX Design' }
    ]
  },
  {
    questionText: 'What kind of outcome makes you feel proudest?',
    category: 'Future Goals',
    questionType: 'multiple-choice',
    options: [
      { optionText: 'Building a useful tool or system', score: 2, targetMajor: 'Computer Science' },
      { optionText: 'Improving someone’s health or wellbeing', score: 2, targetMajor: 'Psychology' },
      { optionText: 'Growing a brand or business result', score: 2, targetMajor: 'Marketing' },
      { optionText: 'Designing something beautiful and effective', score: 2, targetMajor: 'Product Design' }
    ]
  },
  {
    questionText: 'I naturally notice patterns in numbers, charts, or reports.',
    category: 'Skills',
    questionType: 'likert',
    options: [
      { optionText: 'Strongly Disagree', score: 0, targetMajor: 'Fine Arts' },
      { optionText: 'Disagree', score: 1, targetMajor: 'Communications' },
      { optionText: 'Neutral', score: 2, targetMajor: 'Accounting' },
      { optionText: 'Agree', score: 3, targetMajor: 'Economics' },
      { optionText: 'Strongly Agree', score: 4, targetMajor: 'Data Science' }
    ]
  },
  {
    questionText: 'Which role would you choose in a group project?',
    category: 'Work Style',
    questionType: 'multiple-choice',
    options: [
      { optionText: 'Technical builder or coder', score: 2, targetMajor: 'Software Engineering' },
      { optionText: 'Researcher and evidence checker', score: 2, targetMajor: 'Research Sciences' },
      { optionText: 'Presenter and communicator', score: 2, targetMajor: 'Communications' },
      { optionText: 'Organizer and team coordinator', score: 2, targetMajor: 'Business Management' }
    ]
  },
  {
    questionText: 'I enjoy learning how the human body and health systems work.',
    category: 'Interests',
    questionType: 'likert',
    options: [
      { optionText: 'Strongly Disagree', score: 0, targetMajor: 'Economics' },
      { optionText: 'Disagree', score: 1, targetMajor: 'Computer Science' },
      { optionText: 'Neutral', score: 2, targetMajor: 'Psychology' },
      { optionText: 'Agree', score: 3, targetMajor: 'Biology' },
      { optionText: 'Strongly Agree', score: 4, targetMajor: 'Medicine' }
    ]
  },
  {
    questionText: 'Which statement sounds most like you?',
    category: 'Skills',
    questionType: 'multiple-choice',
    options: [
      { optionText: 'I like designing user experiences and interfaces', score: 2, targetMajor: 'UI/UX Design' },
      { optionText: 'I like developing business ideas and strategies', score: 2, targetMajor: 'Entrepreneurship' },
      { optionText: 'I like understanding behavior and helping people', score: 2, targetMajor: 'Psychology' },
      { optionText: 'I like engineering practical and efficient solutions', score: 2, targetMajor: 'Engineering' }
    ]
  },
  {
    questionText: 'How do you prefer to make decisions?',
    category: 'Work Style',
    questionType: 'multiple-choice',
    options: [
      { optionText: 'Using evidence and technical logic', score: 2, targetMajor: 'Engineering' },
      { optionText: 'Using empathy and human needs', score: 2, targetMajor: 'Social Work' },
      { optionText: 'Using market insight and business value', score: 2, targetMajor: 'Business Administration' },
      { optionText: 'Using creativity and user perspective', score: 2, targetMajor: 'Product Design' }
    ]
  },
  {
    questionText: 'I would enjoy a career where I constantly learn new technologies or methods.',
    category: 'Future Goals',
    questionType: 'likert',
    options: [
      { optionText: 'Strongly Disagree', score: 0, targetMajor: 'Education' },
      { optionText: 'Disagree', score: 1, targetMajor: 'Accounting' },
      { optionText: 'Neutral', score: 2, targetMajor: 'Data Science' },
      { optionText: 'Agree', score: 3, targetMajor: 'Software Engineering' },
      { optionText: 'Strongly Agree', score: 4, targetMajor: 'Computer Science' }
    ]
  },
  {
    questionText: 'Which topics would you like to discuss most?',
    category: 'Interests',
    questionType: 'multiple-choice',
    options: [
      { optionText: 'Technology, apps, and innovation', score: 2, targetMajor: 'Computer Science' },
      { optionText: 'Business, markets, and investment', score: 2, targetMajor: 'Economics' },
      { optionText: 'Mental health and human behavior', score: 2, targetMajor: 'Psychology' },
      { optionText: 'Art, design, and creative concepts', score: 2, targetMajor: 'Fine Arts' }
    ]
  },
  {
    questionText: 'Which kind of challenge do you prefer?',
    category: 'Skills',
    questionType: 'multiple-choice',
    options: [
      { optionText: 'Debugging a system or solving a logic issue', score: 2, targetMajor: 'Software Engineering' },
      { optionText: 'Improving a team process or plan', score: 2, targetMajor: 'Business Management' },
      { optionText: 'Creating a campaign or message for people', score: 2, targetMajor: 'Marketing' },
      { optionText: 'Studying a scientific problem deeply', score: 2, targetMajor: 'Research Sciences' }
    ]
  },
  {
    questionText: 'I like roles where my work has a clear social or human impact.',
    category: 'Future Goals',
    questionType: 'likert',
    options: [
      { optionText: 'Strongly Disagree', score: 0, targetMajor: 'Accounting' },
      { optionText: 'Disagree', score: 1, targetMajor: 'Engineering' },
      { optionText: 'Neutral', score: 2, targetMajor: 'Psychology' },
      { optionText: 'Agree', score: 3, targetMajor: 'Education' },
      { optionText: 'Strongly Agree', score: 4, targetMajor: 'Social Work' }
    ]
  },
  {
    questionText: 'Which tools sound most exciting to learn?',
    category: 'Interests',
    questionType: 'multiple-choice',
    options: [
      { optionText: 'Programming languages and developer tools', score: 2, targetMajor: 'Computer Science' },
      { optionText: 'Design software and prototyping tools', score: 2, targetMajor: 'UI/UX Design' },
      { optionText: 'Financial models and analytics tools', score: 2, targetMajor: 'Accounting' },
      { optionText: 'Lab equipment and scientific methods', score: 2, targetMajor: 'Biology' }
    ]
  },
  {
    questionText: 'What kind of work pace suits you best?',
    category: 'Work Style',
    questionType: 'multiple-choice',
    options: [
      { optionText: 'Fast-paced problem solving under pressure', score: 2, targetMajor: 'Emergency Medicine' },
      { optionText: 'Structured project cycles and planning', score: 2, targetMajor: 'Engineering' },
      { optionText: 'Flexible creative work with iteration', score: 2, targetMajor: 'Product Design' },
      { optionText: 'Research-heavy work with deep focus', score: 2, targetMajor: 'Research Sciences' }
    ]
  },
  {
    questionText: 'Which long-term goal appeals to you most?',
    category: 'Future Goals',
    questionType: 'multiple-choice',
    options: [
      { optionText: 'Become a highly skilled technical expert', score: 2, targetMajor: 'Engineering' },
      { optionText: 'Build a company or create opportunities', score: 2, targetMajor: 'Entrepreneurship' },
      { optionText: 'Support people directly and improve lives', score: 2, targetMajor: 'Medicine' },
      { optionText: 'Shape ideas, media, or product experiences', score: 2, targetMajor: 'Communications' }
    ]
  }
];

const FALLBACK_COURSE_CONTENT = {
  'Computer Science': {
    skillsToBuild: [
      'Programming basics with Python or JavaScript',
      'Problem solving and logical thinking',
      'Data structures fundamentals',
      'Basic algorithms and debugging',
      'Computer systems and software basics'
    ],
    recommendedCourses: [
      {
        title: 'Python Programming for Beginners',
        source: 'YouTube-ready',
        level: 'Beginner',
        description: 'Build strong programming foundations before moving into deeper computer science topics.',
        whyRecommended: 'A beginner programming course is the best first step for most Computer Science students.',
        searchQuery: 'Python programming for beginners full course YouTube'
      },
      {
        title: 'Data Structures Introduction',
        source: 'YouTube-ready',
        level: 'Beginner to Intermediate',
        description: 'Learn arrays, stacks, queues, linked lists, trees, and basic algorithm thinking.',
        whyRecommended: 'Data structures are one of the most important foundations in Computer Science.',
        searchQuery: 'Data structures full course beginner YouTube'
      },
      {
        title: 'Problem Solving and Algorithms Basics',
        source: 'YouTube-ready',
        level: 'Beginner',
        description: 'Practice thinking step by step and solving technical problems more efficiently.',
        whyRecommended: 'This improves the exact thinking style needed in programming and software courses.',
        searchQuery: 'Problem solving algorithms basics beginners YouTube'
      }
    ],
    learningPath: [
      'Start with one beginner programming course.',
      'Move to problem solving and simple coding exercises.',
      'Study data structures and basic algorithms.',
      'Build a small project to practice your skills.'
    ],
    aiAdvice:
      'Start with programming fundamentals first. Do not rush into advanced topics before becoming comfortable with writing, reading, and debugging simple code.',
    youtubeSearchHints: [
      'Python programming for beginners full course YouTube',
      'Computer science basics for beginners YouTube',
      'Data structures full course beginner YouTube'
    ]
  },
  Medicine: {
    skillsToBuild: [
      'Biology foundations',
      'Human anatomy basics',
      'Medical terminology',
      'Scientific study habits',
      'Critical reading and memorization'
    ],
    recommendedCourses: [
      {
        title: 'Biology Basics for Pre-Med Students',
        source: 'YouTube-ready',
        level: 'Beginner',
        description: 'Review essential biology concepts that support future medical study.',
        whyRecommended: 'Biology is one of the strongest foundations for Medicine.',
        searchQuery: 'Biology basics for pre med students YouTube'
      },
      {
        title: 'Human Anatomy Introduction',
        source: 'YouTube-ready',
        level: 'Beginner',
        description: 'Learn the basic structure of the human body and major body systems.',
        whyRecommended: 'This helps students become more familiar with core medical topics early.',
        searchQuery: 'Human anatomy basics full course YouTube'
      },
      {
        title: 'Medical Terminology for Beginners',
        source: 'YouTube-ready',
        level: 'Beginner',
        description: 'Understand the most common medical words and terms before deeper study.',
        whyRecommended: 'Medical terminology makes future health-related learning much easier.',
        searchQuery: 'Medical terminology for beginners YouTube'
      }
    ],
    learningPath: [
      'Begin with biology and scientific study habits.',
      'Study anatomy and body systems at a basic level.',
      'Learn medical terminology and health vocabulary.',
      'Review and organize your learning with summaries and diagrams.'
    ],
    aiAdvice:
      'Medicine requires consistency more than speed. Build a strong biology and anatomy foundation first, then focus on understanding before memorizing.',
    youtubeSearchHints: [
      'Biology basics for pre med students YouTube',
      'Human anatomy basics full course YouTube',
      'Medical terminology for beginners YouTube'
    ]
  },
  'Business Administration': {
    skillsToBuild: [
      'Business fundamentals',
      'Communication and presentation skills',
      'Basic finance and accounting awareness',
      'Leadership and teamwork',
      'Strategic thinking'
    ],
    recommendedCourses: [
      {
        title: 'Business Fundamentals for Beginners',
        source: 'YouTube-ready',
        level: 'Beginner',
        description: 'Get introduced to management, business functions, and core concepts.',
        whyRecommended: 'This gives a broad foundation before specialization.',
        searchQuery: 'Business fundamentals for beginners YouTube'
      },
      {
        title: 'Introduction to Marketing and Management',
        source: 'YouTube-ready',
        level: 'Beginner',
        description: 'Understand how businesses attract customers and manage operations.',
        whyRecommended: 'Marketing and management are core areas in business study.',
        searchQuery: 'Introduction to marketing and management YouTube'
      },
      {
        title: 'Basic Accounting and Finance',
        source: 'YouTube-ready',
        level: 'Beginner',
        description: 'Learn the language of money, budgeting, and financial decisions.',
        whyRecommended: 'Even general business students benefit from finance basics early.',
        searchQuery: 'Basic accounting and finance for beginners YouTube'
      }
    ],
    learningPath: [
      'Start with business fundamentals and common business terms.',
      'Learn communication, teamwork, and presentation basics.',
      'Study marketing, management, and basic finance concepts.',
      'Apply your knowledge through a simple business case or project.'
    ],
    aiAdvice:
      'Try to build both business knowledge and people skills. Business success depends on communication, teamwork, and understanding how organizations work.',
    youtubeSearchHints: [
      'Business fundamentals for beginners YouTube',
      'Introduction to management and marketing YouTube',
      'Basic accounting and finance for beginners YouTube'
    ]
  }
};

async function generateText(input, {
  instructions = '',
  temperature = 0.4,
  maxOutputTokens = 2000
} = {}) {
  if (!openai) return null;

  const response = await openai.responses.create({
    model: OPENAI_MODEL,
    instructions,
    input,
    temperature,
    max_output_tokens: maxOutputTokens
  });

  return response.output_text ? String(response.output_text).trim() : null;
}

function safeJsonParse(text) {
  if (!text) return null;

  const cleaned = String(text)
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '');

  try {
    return JSON.parse(cleaned);
  } catch (error) {
    return null;
  }
}

function chunkIntoSections(questions) {
  const categories = ['Interests', 'Skills', 'Work Style', 'Future Goals'];

  return questions.map((question, index) => ({
    ...question,
    category: question.category || categories[Math.floor(index / 5)] || 'Interests',
    questionOrder: index + 1,
    options: (question.options || []).map((option, optionIndex) => ({
      optionText: option.optionText,
      score: Number(option.score ?? 0),
      targetMajor: option.targetMajor || 'Computer Science',
      optionOrder: option.optionOrder || optionIndex + 1
    }))
  }));
}

function normalizeQuestionType(type = '') {
  const value = String(type).trim().toLowerCase();
  if (value === 'likert') return 'likert';
  return 'multiple-choice';
}

function buildQuestionSimilarityKey(questionText = '') {
  return String(questionText)
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isAllowedMajor(major = '') {
  return ALLOWED_MAJORS.includes(String(major).trim());
}

function hasDuplicateMajorDominance(options = []) {
  const majors = options.map((option) => option.targetMajor).filter(Boolean);
  const uniqueMajors = new Set(majors);
  return uniqueMajors.size < 3;
}

function normalizeLikertOptions(targetMajors = []) {
  const uniqueMajors = [...new Set(targetMajors.filter(isAllowedMajor))];
  const fallbackMajors = ['Engineering', 'Communications', 'Psychology', 'Biology', 'Medicine'];

  for (const major of fallbackMajors) {
    if (uniqueMajors.length >= 5) break;
    if (!uniqueMajors.includes(major)) uniqueMajors.push(major);
  }

  while (uniqueMajors.length < 5) {
    uniqueMajors.push('Computer Science');
  }

  return [
    { optionText: 'Strongly Disagree', score: 0, targetMajor: uniqueMajors[0] },
    { optionText: 'Disagree', score: 1, targetMajor: uniqueMajors[1] },
    { optionText: 'Neutral', score: 2, targetMajor: uniqueMajors[2] },
    { optionText: 'Agree', score: 3, targetMajor: uniqueMajors[3] },
    { optionText: 'Strongly Agree', score: 4, targetMajor: uniqueMajors[4] }
  ];
}

function detectGenericQuestion(questionText = '') {
  const text = buildQuestionSimilarityKey(questionText);

  const weakPatterns = [
    'what do you think about',
    'how do you feel about success',
    'what is your dream',
    'what matters most to you',
    'what kind of person are you',
    'what do you value most'
  ];

  return weakPatterns.some((pattern) => text.includes(pattern));
}

function isDiscriminativeQuestion(question) {
  const options = question.options || [];
  const majors = options.map((option) => option.targetMajor).filter(Boolean);
  const uniqueMajors = new Set(majors);

  if (question.questionType === 'multiple-choice') return uniqueMajors.size >= 4;
  if (question.questionType === 'likert') return uniqueMajors.size >= 4;
  return false;
}

function hasEnoughVariety(questions) {
  const seenTexts = new Set();
  const categoryCounts = {
    Interests: 0,
    Skills: 0,
    'Work Style': 0,
    'Future Goals': 0
  };

  for (const question of questions) {
    const key = buildQuestionSimilarityKey(question.questionText);
    if (seenTexts.has(key)) return false;
    seenTexts.add(key);

    if (categoryCounts[question.category] !== undefined) {
      categoryCounts[question.category] += 1;
    }
  }

  return Object.values(categoryCounts).every((count) => count >= 4);
}

function isQuestionTooSimilar(questionText, existingKeys) {
  const key = buildQuestionSimilarityKey(questionText);
  return existingKeys.has(key);
}

function sanitizeQuestionsPayload(payload) {
  const questions = Array.isArray(payload?.questions) ? payload.questions : [];
  const usedSimilarityKeys = new Set();

  const normalized = questions
    .map((question, questionIndex) => {
      const questionText = String(question.questionText || question.question || '').trim();
      const category = String(question.category || '').trim();
      const questionType = normalizeQuestionType(question.questionType || question.type);
      const similarityKey = buildQuestionSimilarityKey(questionText);

      if (!questionText || questionText.length < 20) return null;
      if (detectGenericQuestion(questionText)) return null;
      if (isQuestionTooSimilar(questionText, usedSimilarityKeys)) return null;

      let options = Array.isArray(question.options)
        ? question.options
            .map((option, optionIndex) => ({
              optionText: String(option.optionText || option.text || '').trim(),
              score: Number(option.score ?? 0),
              targetMajor: String(option.targetMajor || '').trim(),
              optionOrder: Number(option.optionOrder || optionIndex + 1)
            }))
            .filter((option) => option.optionText && isAllowedMajor(option.targetMajor))
        : [];

      if (questionType === 'likert') {
        const existingMajors = options.map((option) => option.targetMajor).filter(Boolean);
        options = normalizeLikertOptions(existingMajors).map((option, optionIndex) => ({
          ...option,
          optionOrder: optionIndex + 1
        }));
      } else {
        options = options.slice(0, 4);
      }

      const requiredOptionCount = questionType === 'likert' ? 5 : 4;
      if (options.length !== requiredOptionCount) return null;
      if (hasDuplicateMajorDominance(options)) return null;

      const normalizedQuestion = {
        questionText,
        category,
        questionType,
        questionOrder: questionIndex + 1,
        options
      };

      if (!isDiscriminativeQuestion(normalizedQuestion)) return null;

      usedSimilarityKeys.add(similarityKey);
      return normalizedQuestion;
    })
    .filter(Boolean)
    .slice(0, 20);

  const chunked = chunkIntoSections(normalized);

  if (chunked.length < 16) return null;
  if (!hasEnoughVariety(chunked)) return null;

  return chunked;
}

async function tryGenerateDynamicQuestions(prompt, temperature = 0.35) {
  const text = await generateText(prompt, {
    instructions:
      'Return valid JSON only. Do not use markdown. Follow the requested schema exactly.',
    temperature,
    maxOutputTokens: 5000
  });

  const parsed = safeJsonParse(text);
  return sanitizeQuestionsPayload(parsed);
}

async function generateDynamicQuestions() {
  if (!openai) {
    return chunkIntoSections(FALLBACK_QUESTIONS);
  }

  const primaryPrompt = `
Generate exactly 20 smart, varied, and discriminative questions for a university major recommendation assessment.

Strict rules:
- Use exactly these 4 categories only: Interests, Skills, Work Style, Future Goals.
- Generate exactly 5 questions per category.
- Mix question types between multiple-choice and likert.
- For multiple-choice questions: provide exactly 4 options.
- For likert questions: provide exactly 5 options using this exact order:
  Strongly Disagree, Disagree, Neutral, Agree, Strongly Agree
- Every option must include: optionText, score, targetMajor.
- targetMajor must be one of these only:
  Computer Science, Medicine, Business Administration, Fine Arts, Engineering,
  UI/UX Design, Communications, Product Design, Business Management, Economics,
  Marketing, Biology, Data Science, Research Sciences, Education, Psychology,
  Social Work, Software Engineering, Emergency Medicine, Accounting, Entrepreneurship.
- Avoid vague, generic, or repetitive questions.
- Make questions student-friendly and realistic.
- Questions must help distinguish between similar majors, not just confirm one major.
- For likert questions, do NOT assign all 5 options to the same major.
- For likert questions, use a diverse spread of majors across the 5 options.
- For multiple-choice questions, make all 4 options meaningfully different.

JSON shape:
{
  "questions": [
    {
      "questionText": "...",
      "category": "Interests",
      "questionType": "multiple-choice",
      "options": [
        { "optionText": "...", "score": 2, "targetMajor": "Computer Science" }
      ]
    }
  ]
}
`;

  const retryPrompt = `
Generate exactly 20 high-quality, discriminative questions for a university major recommendation system.

Important corrections:
- Reject generic self-reflection wording.
- Avoid repeating the same theme.
- Likert questions must NOT map all choices to one major.
- Each question should help differentiate between majors that could otherwise seem similar.
- Ensure strong variety in themes, wording, and major targets.
- Keep the same JSON format as requested before.
`;

  try {
    const firstAttempt = await tryGenerateDynamicQuestions(primaryPrompt, 0.35);
    if (firstAttempt) return firstAttempt;

    const secondAttempt = await tryGenerateDynamicQuestions(retryPrompt, 0.45);
    if (secondAttempt) return secondAttempt;

    return chunkIntoSections(FALLBACK_QUESTIONS);
  } catch (error) {
    console.error('OpenAI questions generation failed:', error.message);
    return chunkIntoSections(FALLBACK_QUESTIONS);
  }
}

function buildAnswerSummary(answerDetails) {
  return answerDetails.map((item, index) => ({
    questionNumber: index + 1,
    category: item.category,
    questionText: item.questionText,
    selectedOptions: item.selectedOptions.map((option) => option.optionText)
  }));
}

function sanitizeRecommendationPayload(payload, fallbackMajor, fallbackExplanation, topMajors) {
  const recommendedMajor = String(payload?.recommendedMajor || fallbackMajor || 'Computer Science').trim();
  const explanation = String(payload?.explanation || fallbackExplanation).trim();
  const majorDescription = String(
    payload?.majorDescription ||
      'This field matches your answers by aligning with your strengths, interests, and future goals.'
  ).trim();

  const studyPlan = Array.isArray(payload?.studyPlan)
    ? payload.studyPlan.map((item) => String(item).trim()).filter(Boolean)
    : [
        'Year 1: Build a strong foundation in the basics of the field.',
        'Year 2: Explore core technical and theoretical subjects.',
        'Year 3: Focus on specialization, projects, and practical experience.',
        'Year 4: Complete advanced electives, internships, and capstone work.'
      ];

  const subjectDescriptions = Array.isArray(payload?.subjectDescriptions)
    ? payload.subjectDescriptions.map((item) => String(item).trim()).filter(Boolean)
    : [
        'Core theory courses build your academic foundation.',
        'Practical subjects help you apply knowledge in real scenarios.',
        'Project-based modules develop teamwork and problem-solving skills.'
      ];

  const careerPaths = Array.isArray(payload?.careerPaths)
    ? payload.careerPaths.map((item) => String(item).trim()).filter(Boolean)
    : topMajors.map((item) => item.major).slice(0, 3);

  return {
    recommendedMajor,
    explanation,
    majorDescription,
    studyPlan,
    subjectDescriptions,
    careerPaths
  };
}

async function generateRecommendationDetails(recommendedMajor, topMajors, answerDetails) {
  const fallbackExplanation = `Based on your answers, ${recommendedMajor} appears to be the strongest fit for your interests, skills, work style, and long-term goals.`;

  if (!openai) {
    return sanitizeRecommendationPayload({}, recommendedMajor, fallbackExplanation, topMajors);
  }

  const prompt = `
You are an academic advisor helping a student choose a university major.
Use the recommendation context below and return valid JSON only.

Top major candidates with scores: ${JSON.stringify(topMajors)}
Selected answer summary: ${JSON.stringify(buildAnswerSummary(answerDetails))}
Primary recommended major: ${recommendedMajor}

Return JSON in this exact shape:
{
  "recommendedMajor": "",
  "explanation": "",
  "majorDescription": "",
  "studyPlan": ["", "", "", ""],
  "subjectDescriptions": ["", "", ""],
  "careerPaths": ["", "", ""]
}

Rules:
- explanation should be 2 to 3 sentences in clear English.
- studyPlan should contain 4 concise items, one for each academic year.
- subjectDescriptions should contain 3 concise items.
- careerPaths should contain 3 concise job titles.
- Keep everything practical and student-friendly.
`;

  try {
    const text = await generateText(prompt, {
      instructions:
        'Return valid JSON only. Do not use markdown. Keep recommendations practical and concise.',
      temperature: 0.4,
      maxOutputTokens: 1600
    });

    const parsed = safeJsonParse(text);
    return sanitizeRecommendationPayload(parsed || {}, recommendedMajor, fallbackExplanation, topMajors);
  } catch (error) {
    console.error('OpenAI recommendation generation failed:', error.message);
    return sanitizeRecommendationPayload({}, recommendedMajor, fallbackExplanation, topMajors);
  }
}

function classifyChatIntent(userMessage = '') {
  const text = String(userMessage).toLowerCase().trim();

  if (
    text.length < 35 ||
    text.startsWith('what ') ||
    text.startsWith('why ') ||
    text.startsWith('how ') ||
    text.startsWith('can ') ||
    text.startsWith('is ') ||
    text.startsWith('should ')
  ) {
    return 'short';
  }

  if (
    text.includes('explain') ||
    text.includes('details') ||
    text.includes('more about') ||
    text.includes('tell me more')
  ) {
    return 'detailed';
  }

  return 'normal';
}

async function generateChatReply(recommendedMajor, explanation, userMessage) {
  const fallbackReply = `Your best match is ${recommendedMajor}. Ask a more specific question and I’ll answer briefly and directly.`;

  if (!openai) {
    console.error('OpenAI client is not initialized. Check OPENAI_API_KEY in .env');
    return fallbackReply;
  }

  const intent = classifyChatIntent(userMessage);

  const instructions =
    intent === 'short'
      ? 'You are an academic advisor chatbot. Reply in clear English. Keep the answer short, direct, and relevant. Use 1 to 3 sentences only. Do not repeat the full recommendation unless needed.'
      : intent === 'detailed'
      ? 'You are an academic advisor chatbot. Reply in clear English. Be helpful and specific, but stay focused on the exact question. Avoid repetition and unnecessary introduction.'
      : 'You are an academic advisor chatbot. Reply in clear English. Keep the answer relevant, concise, and practical. Avoid repeating the same explanation every time.';

  const prompt = `
Student recommended major: ${recommendedMajor}
Recommendation context: ${explanation}

Student question:
"${userMessage}"

Answer only what the student asked.
If the question is simple, answer briefly.
If the question asks for more detail, then explain more.
Do not use bullet points unless absolutely necessary.
`;

  try {
    const text = await generateText(prompt, {
      instructions,
      temperature: 0.35,
      maxOutputTokens: intent === 'short' ? 220 : 500
    });

    const cleanedReply = text?.replace(/\s+/g, ' ').trim();
    return cleanedReply || fallbackReply;
  } catch (error) {
    console.error('OpenAI chat generation failed:', error.message);
    return fallbackReply;
  }
}

function getFallbackCourseContent(major) {
  return (
    FALLBACK_COURSE_CONTENT[major] || {
      skillsToBuild: [
        `Understand the basics of ${major}`,
        'Build beginner study habits',
        'Strengthen problem solving and communication',
        'Practice with simple projects or case studies'
      ],
      recommendedCourses: [
        {
          title: `${major} Fundamentals`,
          source: 'YouTube-ready',
          level: 'Beginner',
          description: `An introductory course path to help students start learning ${major}.`,
          whyRecommended: `This gives a clear and simple starting point for students interested in ${major}.`,
          searchQuery: `${major} fundamentals for beginners YouTube`
        },
        {
          title: `${major} Beginner Skills`,
          source: 'YouTube-ready',
          level: 'Beginner',
          description: `A practical beginner path focused on the core skills needed in ${major}.`,
          whyRecommended: `It helps the student build confidence before moving to harder topics.`,
          searchQuery: `${major} beginner skills course YouTube`
        },
        {
          title: `${major} Intro Learning Path`,
          source: 'YouTube-ready',
          level: 'Beginner',
          description: `A first learning path to understand the main ideas and direction of the field.`,
          whyRecommended: `It helps students understand what they will study and how to begin.`,
          searchQuery: `${major} introduction full course YouTube`
        }
      ],
      learningPath: [
        `Start with a beginner introduction to ${major}.`,
        'Study the main concepts and vocabulary.',
        'Practice with examples, exercises, or mini tasks.',
        'Move to more specialized topics after building a strong foundation.'
      ],
      aiAdvice:
        'Begin with the foundation topics first and focus on consistency. A clear start is more important than trying to learn everything at once.',
      youtubeSearchHints: [
        `${major} fundamentals for beginners YouTube`,
        `${major} introduction full course YouTube`,
        `${major} beginner skills course YouTube`
      ]
    }
  );
}

function sanitizeCourseContentPayload(payload, major) {
  const fallback = getFallbackCourseContent(major);

  const skillsToBuild = Array.isArray(payload?.skillsToBuild)
    ? payload.skillsToBuild.map((item) => String(item).trim()).filter(Boolean).slice(0, 5)
    : fallback.skillsToBuild;

  const recommendedCourses = Array.isArray(payload?.recommendedCourses)
    ? payload.recommendedCourses
        .map((course) => ({
          title: String(course?.title || '').trim(),
          source: String(course?.source || 'YouTube-ready').trim(),
          level: String(course?.level || 'Beginner').trim(),
          description: String(course?.description || '').trim(),
          whyRecommended: String(course?.whyRecommended || '').trim(),
          searchQuery: String(course?.searchQuery || '').trim()
        }))
        .filter((course) => course.title && course.description)
        .slice(0, 6)
    : fallback.recommendedCourses;

  const learningPath = Array.isArray(payload?.learningPath)
    ? payload.learningPath.map((item) => String(item).trim()).filter(Boolean).slice(0, 5)
    : fallback.learningPath;

  const aiAdvice = String(payload?.aiAdvice || fallback.aiAdvice).trim();

  const youtubeSearchHints = Array.isArray(payload?.youtubeSearchHints)
    ? payload.youtubeSearchHints.map((item) => String(item).trim()).filter(Boolean).slice(0, 5)
    : fallback.youtubeSearchHints;

  return {
    major,
    skillsToBuild: skillsToBuild.length ? skillsToBuild : fallback.skillsToBuild,
    recommendedCourses: recommendedCourses.length ? recommendedCourses : fallback.recommendedCourses,
    learningPath: learningPath.length ? learningPath : fallback.learningPath,
    aiAdvice: aiAdvice || fallback.aiAdvice,
    youtubeSearchHints: youtubeSearchHints.length ? youtubeSearchHints : fallback.youtubeSearchHints
  };
}

async function generateCourseContentForMajor(major, topMajors = []) {
  const normalizedMajor = String(major || '').trim() || 'Computer Science';
  const fallback = getFallbackCourseContent(normalizedMajor);

  if (!openai) {
    return sanitizeCourseContentPayload(fallback, normalizedMajor);
  }

  const prompt = `
You are helping a student prepare for the university major: ${normalizedMajor}.
The student's top recommended majors are: ${JSON.stringify(topMajors)}.

Return valid JSON only in this exact shape:
{
  "skillsToBuild": ["", "", "", "", ""],
  "recommendedCourses": [
    {
      "title": "",
      "source": "YouTube-ready",
      "level": "Beginner",
      "description": "",
      "whyRecommended": "",
      "searchQuery": ""
    }
  ],
  "learningPath": ["", "", "", ""],
  "aiAdvice": "",
  "youtubeSearchHints": ["", "", ""]
}

Rules:
- skillsToBuild: exactly 5 short beginner skills
- recommendedCourses: 3 to 5 items
- all courses should be beginner-friendly and realistic
- source should stay "YouTube-ready"
- searchQuery should be useful later for YouTube search
- learningPath should contain 4 short ordered steps
- aiAdvice should be 2 to 3 practical sentences
- keep everything simple, clear, and student-friendly
`;

  try {
    const text = await generateText(prompt, {
      instructions:
        'Return valid JSON only. Do not use markdown. Keep it simple, practical, and useful for students.',
      temperature: 0.4,
      maxOutputTokens: 1800
    });

    const parsed = safeJsonParse(text);
    return sanitizeCourseContentPayload(parsed || {}, normalizedMajor);
  } catch (error) {
    console.error('OpenAI course generation failed:', error.message);
    return sanitizeCourseContentPayload(fallback, normalizedMajor);
  }
}

module.exports = {
  FALLBACK_QUESTIONS,
  generateDynamicQuestions,
  generateRecommendationDetails,
  generateChatReply,
  generateCourseContentForMajor
};