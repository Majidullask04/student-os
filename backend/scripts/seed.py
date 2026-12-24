import asyncio
import sys
import os

# Add backend directory to sys.path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import select
from app.db.session import async_session_factory
from app.models import Creator, Resource, Job, Community

SEED_CREATORS = [
    {
        "id": "karpathy",
        "name": "Andrej Karpathy",
        "handle": "@karpathy",
        "avatar_url": "https://avatars.githubusercontent.com/u/241138",
        "verified": True,
        "followers": "1.2M",
        "follower_count": 1200000.0,
        "platform": "YouTube",
        "bio": "Founding member of OpenAI, former Director of AI at Tesla. Deep learning educator.",
        "tags": ["Neural Networks", "LLMs", "Micrograd", "nanoGPT", "Deep Learning"],
        "featured_series": ["Neural Networks: Zero to Hero", "Building nanoGPT"],
        "why_relevant": "The single best foundational educator for modern LLM and neural network architecture.",
        "roadmap_coverage": {"stages": [1, 2, 3], "coverage": 95}
    },
    {
        "id": "kunalkushwaha",
        "name": "Kunal Kushwaha",
        "handle": "@kunalstwt",
        "avatar_url": "https://avatars.githubusercontent.com/u/42698533",
        "verified": True,
        "followers": "550K",
        "follower_count": 550000.0,
        "platform": "YouTube",
        "bio": "Open source evangelist, founder of WeMakeDevs. DevOps, Git, and DSA specialist.",
        "tags": ["Git", "GitHub", "DevOps", "Docker", "Kubernetes", "Open Source"],
        "featured_series": ["Complete DevOps Bootcamp", "Git & GitHub Masterclass"],
        "why_relevant": "Hands-on, project-centric tutorials covering modern cloud-native toolchains.",
        "roadmap_coverage": {"stages": [1, 4], "coverage": 85}
    },
    {
        "id": "fireship",
        "name": "Fireship (Jeff Delaney)",
        "handle": "@fireship_dev",
        "avatar_url": "https://avatars.githubusercontent.com/u/46284632",
        "verified": True,
        "followers": "3.1M",
        "follower_count": 3100000.0,
        "platform": "YouTube",
        "bio": "High-intensity code tutorials to help you build apps faster.",
        "tags": ["Full Stack", "TypeScript", "FastAPI", "Next.js", "AI Tooling"],
        "featured_series": ["100 Seconds of Code", "Full Stack AI App in 10 Minutes"],
        "why_relevant": "Rapid concept introduction and high-level architectural overviews.",
        "roadmap_coverage": {"stages": [1, 2], "coverage": 70}
    },
    {
        "id": "hiteshchoudhary",
        "name": "Hitesh Choudhary",
        "handle": "@HiteshChoudharydotcom",
        "avatar_url": "https://avatars.githubusercontent.com/u/11613311",
        "verified": True,
        "followers": "1.1M",
        "follower_count": 1100000.0,
        "platform": "YouTube",
        "bio": "Passionate teacher, ex-CTO, building Chai aur Code series.",
        "tags": ["Python", "JavaScript", "Backend", "FastAPI", "Full Stack"],
        "featured_series": ["Chai aur Python", "Chai aur Backend"],
        "why_relevant": "Pragmatic, ground-up deep dives into engineering fundamentals.",
        "roadmap_coverage": {"stages": [1, 2], "coverage": 80}
    },
    {
        "id": "theboringeducation",
        "name": "The Boring Education",
        "handle": "@TheBoringEducation",
        "avatar_url": "https://www.theboringeducation.com/images/og-image.png",
        "verified": True,
        "followers": "50K+",
        "follower_count": 50000.0,
        "platform": "Web",
        "bio": "Tech education platform offering free roadmaps, DSA prep, interview sheets, and career playbooks.",
        "tags": ["Roadmaps", "DSA", "System Design", "Interview Prep", "Full Stack", "AI/ML"],
        "featured_series": ["DSA Yatra", "PrepYatra", "Tech Roadmaps"],
        "why_relevant": "Structured roadmaps and interview preparation guides tailored for engineering students.",
        "roadmap_coverage": {"stages": [1, 2, 3, 4], "coverage": 90}
    },
    {
        "id": "3blue1brown",
        "name": "3Blue1Brown",
        "handle": "@3blue1brown",
        "avatar_url": "https://img.youtube.com/vi/aircAruvnKk/hqdefault.jpg",
        "verified": True,
        "followers": "7M+",
        "follower_count": 7000000.0,
        "platform": "YouTube",
        "bio": "Visual mathematics, linear algebra, neural networks, and transformer intuition.",
        "tags": ["Deep Learning", "Transformers", "Math", "Neural Networks"],
        "featured_series": ["Deep Learning Series", "Essence of Linear Algebra"],
        "why_relevant": "Best visual intuition for neural networks and how Transformers work under the hood.",
        "roadmap_coverage": {"stages": [1, 2], "coverage": 85},
    },
    {
        "id": "takeuforward",
        "name": "take U forward (Striver)",
        "handle": "@takeUforward",
        "avatar_url": "https://img.youtube.com/vi/0bHoB32fuj0/hqdefault.jpg",
        "verified": True,
        "followers": "1.14M",
        "follower_count": 1140000.0,
        "platform": "YouTube",
        "bio": "Structured DSA, Dynamic Programming, Graphs, and placement preparation courses.",
        "tags": ["DSA", "Algorithms", "Placements", "C++", "Java", "Python"],
        "featured_series": ["Striver's A2Z DSA Course", "Graph Series", "DP Series"],
        "why_relevant": "Industry-standard free DSA and coding interview curriculum for engineering placements.",
        "roadmap_coverage": {"stages": [1, 2, 3], "coverage": 95},
    },
    {
        "id": "freecodecamp",
        "name": "freeCodeCamp.org",
        "handle": "@freecodecamp",
        "avatar_url": "https://img.youtube.com/vi/lYjnKC53G8Q/hqdefault.jpg",
        "verified": True,
        "followers": "12M",
        "follower_count": 12000000.0,
        "platform": "YouTube",
        "bio": "Free full-length courses in programming, full-stack web dev, AI, and computer science.",
        "tags": ["Full Stack", "FastAPI", "React", "Python", "CS Fundamentals"],
        "featured_series": ["Full Stack FastAPI & React", "React & TypeScript Courses"],
        "why_relevant": "Complete end-to-end project courses matching Student OS's React + FastAPI stack.",
        "roadmap_coverage": {"stages": [1, 2, 3], "coverage": 90},
    },
    {
        "id": "bytebytego",
        "name": "ByteByteGo",
        "handle": "@ByteByteGo",
        "avatar_url": "https://img.youtube.com/vi/mOD1S75idVY/hqdefault.jpg",
        "verified": True,
        "followers": "1M+",
        "follower_count": 1000000.0,
        "platform": "YouTube",
        "bio": "Visual system design, microservices, distributed systems, and architecture breakdowns.",
        "tags": ["System Design", "Microservices", "REST APIs", "Architecture"],
        "featured_series": ["System Design Fundamentals"],
        "why_relevant": "Clear visual explanations of production backend architecture and system design.",
        "roadmap_coverage": {"stages": [2, 3, 4], "coverage": 85},
    },
    {
        "id": "techworldwithnana",
        "name": "TechWorld with Nana",
        "handle": "@TechWorldwithNana",
        "avatar_url": "https://img.youtube.com/vi/3c-iBn73dDE/hqdefault.jpg",
        "verified": True,
        "followers": "1M+",
        "follower_count": 1000000.0,
        "platform": "YouTube",
        "bio": "Hands-on DevOps, Docker, Kubernetes, CI/CD, and cloud engineering courses.",
        "tags": ["Docker", "Kubernetes", "DevOps", "CI/CD", "Cloud"],
        "featured_series": ["Docker Tutorial for Beginners", "Kubernetes Full Course"],
        "why_relevant": "Practical containerization and deployment skills for shipping full-stack apps.",
        "roadmap_coverage": {"stages": [3, 4], "coverage": 85},
    },
    {
        "id": "preparationstreet",
        "name": "Preparation Street",
        "handle": "@preparationstreet",
        "avatar_url": "https://www.preparationstreet.com/favicon.ico",
        "verified": True,
        "followers": "Community",
        "follower_count": 10000.0,
        "platform": "Web",
        "bio": "Structured coding foundations, algorithmic thinking, and placement preparation sheets.",
        "tags": ["Coding Foundations", "Number Theory", "Pattern Printing", "Recursion", "Placements"],
        "featured_series": ["150 Problem Sheet — Coding Foundations"],
        "why_relevant": "Beginner-first pre-DSA progression covering loops, math logic, patterns, and recursion before trees and graphs.",
        "roadmap_coverage": {"stages": [1], "coverage": 90},
    },
]

SEED_RESOURCES = [
    {
        "title": "Neural Networks: Zero to Hero by Andrej Karpathy",
        "platform": "YouTube Video",
        "creator": "Andrej Karpathy",
        "thumbnail_url": "https://img.youtube.com/vi/VMj-3S1tku0/maxresdefault.jpg",
        "category": "AI & Deep Learning",
        "tags": ["Python", "PyTorch", "Backpropagation", "Neural Networks"],
        "difficulty": "Intermediate",
        "duration": "2h 30m",
        "url": "https://www.youtube.com/watch?v=VMj-3S1tku0",
        "rating": 4.95
    },
    {
        "title": "Complete Git and GitHub Tutorial by Kunal Kushwaha",
        "platform": "YouTube Video",
        "creator": "Kunal Kushwaha",
        "thumbnail_url": "https://img.youtube.com/vi/apGV9Kg7ics/maxresdefault.jpg",
        "category": "DevOps & Tooling",
        "tags": ["Git", "GitHub", "Version Control", "Open Source"],
        "difficulty": "Beginner",
        "duration": "2h 15m",
        "url": "https://www.youtube.com/watch?v=apGV9Kg7ics",
        "rating": 4.9
    },
    {
        "title": "FastAPI Full Course 2026 — Modern Python APIs",
        "platform": "Course",
        "creator": "Fireship",
        "thumbnail_url": "https://img.youtube.com/vi/0sOvCWFmrtA/maxresdefault.jpg",
        "category": "Backend Engineering",
        "tags": ["FastAPI", "Python", "AsyncIO", "Pydantic"],
        "difficulty": "Intermediate",
        "duration": "1h 45m",
        "url": "https://fastapi.tiangolo.com/tutorial/",
        "rating": 4.85
    },
    # The Boring Education — Curated External Guides (AI Engineering)
    {
        "title": "Agentic AI Engineer Roadmap",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "AI Engineering",
        "tags": ["Agentic AI", "LLMs", "AI Agents", "Roadmap"],
        "difficulty": "Intermediate",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/agentic-ai-engineer-roadmap",
        "rating": 4.8
    },
    {
        "title": "AI/ML Engineer Roadmap",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "AI Engineering",
        "tags": ["AI", "Machine Learning", "Python", "Roadmap"],
        "difficulty": "Beginner",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/aiml-engineer-roadmap",
        "rating": 4.8
    },
    {
        "title": "Generative AI Engineer Roadmap",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "AI Engineering",
        "tags": ["GenAI", "LLMs", "RAG", "Roadmap"],
        "difficulty": "Intermediate",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/genai-engineer-roadmap",
        "rating": 4.8
    },
    # The Boring Education — Backend & Frontend
    {
        "title": "Backend Engineer Roadmap",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "Backend & Frontend",
        "tags": ["Backend", "APIs", "Databases", "Roadmap"],
        "difficulty": "Beginner",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/backend-engineer-roadmap",
        "rating": 4.8
    },
    {
        "title": "Frontend Engineer Roadmap",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "Backend & Frontend",
        "tags": ["Frontend", "HTML", "CSS", "JavaScript", "React", "Roadmap"],
        "difficulty": "Beginner",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/frontend-engineer-roadmap",
        "rating": 4.8
    },
    {
        "title": "Mobile App Developer Roadmap",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "Backend & Frontend",
        "tags": ["Mobile", "iOS", "Android", "React Native", "Flutter", "Roadmap"],
        "difficulty": "Beginner",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/mobile-app-developer-roadmap",
        "rating": 4.7
    },
    {
        "title": "Blockchain Engineer Roadmap",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "Backend & Frontend",
        "tags": ["Blockchain", "Web3", "Solidity", "Smart Contracts", "Roadmap"],
        "difficulty": "Intermediate",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/blockchain-engineer-roadmap",
        "rating": 4.7
    },
    # The Boring Education — Cloud, DevOps & Security
    {
        "title": "Cloud Engineer Roadmap",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "Cloud, DevOps & Security",
        "tags": ["Cloud", "AWS", "GCP", "Azure", "Roadmap"],
        "difficulty": "Intermediate",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/cloud-engineer-roadmap",
        "rating": 4.8
    },
    {
        "title": "DevOps Engineer Roadmap",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "Cloud, DevOps & Security",
        "tags": ["DevOps", "Docker", "Kubernetes", "CI/CD", "Roadmap"],
        "difficulty": "Intermediate",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/devops-engineer-roadmap",
        "rating": 4.8
    },
    {
        "title": "Cyber Security Engineer Roadmap",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "Cloud, DevOps & Security",
        "tags": ["Cyber Security", "Networking", "Security", "Roadmap"],
        "difficulty": "Beginner",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/cyber-security-engineer-roadmap",
        "rating": 4.8
    },
    {
        "title": "Ethical Hacking Roadmap",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "Cloud, DevOps & Security",
        "tags": ["Ethical Hacking", "Penetration Testing", "Security", "Roadmap"],
        "difficulty": "Intermediate",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/ethical-hacking-roadmap",
        "rating": 4.7
    },
    # The Boring Education — System Design & Engineering Craft
    {
        "title": "System Design Roadmap",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "System Design & Engineering Craft",
        "tags": ["System Design", "Architecture", "Scalability", "Roadmap"],
        "difficulty": "Intermediate",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/system-design-roadmap",
        "rating": 4.9
    },
    {
        "title": "Clean Code for Developers",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "System Design & Engineering Craft",
        "tags": ["Clean Code", "Best Practices", "Software Craft"],
        "difficulty": "Beginner",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/clean-code-for-developers",
        "rating": 4.8
    },
    {
        "title": "Testing Guide for Developers",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "System Design & Engineering Craft",
        "tags": ["Testing", "Unit Testing", "QA", "Engineering Craft"],
        "difficulty": "Intermediate",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/testing-guide-for-developers",
        "rating": 4.7
    },
    {
        "title": "Git & GitHub Contributor Playbook",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "System Design & Engineering Craft",
        "tags": ["Git", "GitHub", "Open Source", "Version Control"],
        "difficulty": "Beginner",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/git-github-contributor-playbook",
        "rating": 4.8
    },
    {
        "title": "Free APIs Every Developer Should Know",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "System Design & Engineering Craft",
        "tags": ["APIs", "REST", "Projects", "Developer Tools"],
        "difficulty": "Beginner",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/free-apis-every-developer-should-know",
        "rating": 4.7
    },
    # The Boring Education — DSA & Interview Prep
    {
        "title": "DSA Escape Plan 2026",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "DSA & Interview Prep",
        "tags": ["DSA", "Algorithms", "Data Structures", "Interview Prep"],
        "difficulty": "Intermediate",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/dsa-escape-plan-2026",
        "rating": 4.9
    },
    {
        "title": "Placement Preparation Roadmap",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "DSA & Interview Prep",
        "tags": ["Placements", "Interview Prep", "DSA", "Roadmap"],
        "difficulty": "Beginner",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/placement-preparation-roadmap",
        "rating": 4.8
    },
    {
        "title": "System Design Interview Questions",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "DSA & Interview Prep",
        "tags": ["System Design", "Interviews", "Scalability"],
        "difficulty": "Intermediate",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/system-design-interview-questions",
        "rating": 4.8
    },
    {
        "title": "JavaScript Interview Questions",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "DSA & Interview Prep",
        "tags": ["JavaScript", "Frontend", "Interviews"],
        "difficulty": "Intermediate",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/javascript-interview-questions",
        "rating": 4.8
    },
    {
        "title": "React Interview Questions",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "DSA & Interview Prep",
        "tags": ["React", "Frontend", "Interviews"],
        "difficulty": "Intermediate",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/react-interview-questions",
        "rating": 4.8
    },
    {
        "title": "Node.js & Express Interview Questions",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "DSA & Interview Prep",
        "tags": ["Node.js", "Express", "Backend", "Interviews"],
        "difficulty": "Intermediate",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/nodejs-express-interview-questions",
        "rating": 4.8
    },
    {
        "title": "HR Interview Questions",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "DSA & Interview Prep",
        "tags": ["HR", "Behavioral", "Interviews", "Career"],
        "difficulty": "Beginner",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/hr-interview-questions",
        "rating": 4.7
    },
    # The Boring Education — Career & Student Perks
    {
        "title": "Free Stuff Developers Can Get with a Student Email (2026)",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "Career & Student Perks",
        "tags": ["Students", "Free Perks", "Developer Tools"],
        "difficulty": "Beginner",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/free-stuff-developers-can-get-with-student-email-2026",
        "rating": 4.9
    },
    {
        "title": "Cold Email Guide for Developers",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "Career & Student Perks",
        "tags": ["Cold Email", "Networking", "Job Search", "Career"],
        "difficulty": "Beginner",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/cold-email-guide",
        "rating": 4.7
    },
    {
        "title": "LinkedIn for Developers Guide",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "Career & Student Perks",
        "tags": ["LinkedIn", "Personal Branding", "Career"],
        "difficulty": "Beginner",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/linkedin-for-developers-guide",
        "rating": 4.7
    },
    {
        "title": "Referral Strategy Guide",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "Career & Student Perks",
        "tags": ["Referrals", "Networking", "Job Search", "Career"],
        "difficulty": "Beginner",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/referral-strategy-guide",
        "rating": 4.7
    },
    {
        "title": "Freelance Developer Guide",
        "platform": "Guide",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "Career & Student Perks",
        "tags": ["Freelancing", "Clients", "Career"],
        "difficulty": "Intermediate",
        "duration": "Self-paced",
        "url": "https://resources.theboringeducation.com/resources/freelance-developer-guide",
        "rating": 4.7
    },
    # The Boring Education — Satellite Interactive Platforms
    {
        "title": "DSA Yatra — Interactive DSA Practice Platform",
        "platform": "Interactive Platform",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "DSA & Interview Prep",
        "tags": ["DSA", "Practice", "Interactive", "Algorithms"],
        "difficulty": "Beginner",
        "duration": "Ongoing",
        "url": "https://dsayatra.theboringeducation.com",
        "rating": 4.8
    },
    {
        "title": "PrepYatra — Interview Preparation Companion",
        "platform": "Interactive Platform",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "DSA & Interview Prep",
        "tags": ["Interview Prep", "Tracking", "Interactive", "Career"],
        "difficulty": "Beginner",
        "duration": "Ongoing",
        "url": "https://prepyatra.theboringeducation.com",
        "rating": 4.8
    },
    {
        "title": "TechYatra — Curated Tech Learning Paths",
        "platform": "Interactive Platform",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "System Design & Engineering Craft",
        "tags": ["Learning Paths", "Roadmaps", "Interactive", "Web"],
        "difficulty": "Beginner",
        "duration": "Ongoing",
        "url": "https://techyatra.theboringeducation.com",
        "rating": 4.8
    },
    {
        "title": "ResumeYatra — Developer Resume Builder & Review",
        "platform": "Interactive Platform",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "Career & Student Perks",
        "tags": ["Resume", "Job Search", "Interactive", "Career"],
        "difficulty": "Beginner",
        "duration": "Ongoing",
        "url": "https://resumeyatra.theboringeducation.com",
        "rating": 4.8
    },
    {
        "title": "OnCampus — Campus Placement Prep Platform",
        "platform": "Interactive Platform",
        "creator": "The Boring Education",
        "thumbnail_url": "https://www.theboringeducation.com/images/og-image.png",
        "category": "DSA & Interview Prep",
        "tags": ["On-Campus", "Placements", "Interactive", "Students"],
        "difficulty": "Beginner",
        "duration": "Ongoing",
        "url": "https://oncampus.theboringeducation.com",
        "rating": 4.8
    },
    # --- Curated YouTube Courses ---
    {
        "title": "Deep Dive into LLMs like ChatGPT",
        "platform": "YouTube",
        "creator": "Andrej Karpathy",
        "thumbnail_url": "https://img.youtube.com/vi/7xTGNNLPyMI/maxresdefault.jpg",
        "category": "AI Engineering",
        "tags": ["LLMs", "ChatGPT", "Pretraining", "RLHF"],
        "difficulty": "Beginner",
        "duration": "3h 31m",
        "url": "https://www.youtube.com/watch?v=7xTGNNLPyMI",
        "rating": 5.0,
    },
    {
        "title": "Let's Build GPT: From Scratch, in Code, Spelled Out",
        "platform": "YouTube",
        "creator": "Andrej Karpathy",
        "thumbnail_url": "https://img.youtube.com/vi/kCc8FmEb1nY/maxresdefault.jpg",
        "category": "AI Engineering",
        "tags": ["Transformers", "PyTorch", "GPT", "Deep Learning"],
        "difficulty": "Intermediate",
        "duration": "1h 56m",
        "url": "https://www.youtube.com/watch?v=kCc8FmEb1nY",
        "rating": 5.0,
    },
    {
        "title": "Intro to Large Language Models (1hr Talk)",
        "platform": "YouTube",
        "creator": "Andrej Karpathy",
        "thumbnail_url": "https://img.youtube.com/vi/zjkBMFhNj_g/maxresdefault.jpg",
        "category": "AI Engineering",
        "tags": ["LLMs", "AI Foundations", "Security"],
        "difficulty": "Beginner",
        "duration": "1h",
        "url": "https://www.youtube.com/watch?v=zjkBMFhNj_g",
        "rating": 4.9,
    },
    {
        "title": "But What Is a Neural Network? | Deep Learning Chapter 1",
        "platform": "YouTube",
        "creator": "3Blue1Brown",
        "thumbnail_url": "https://img.youtube.com/vi/aircAruvnKk/maxresdefault.jpg",
        "category": "AI Engineering",
        "tags": ["Neural Networks", "Deep Learning", "Math"],
        "difficulty": "Beginner",
        "duration": "19m",
        "url": "https://www.youtube.com/watch?v=aircAruvnKk",
        "rating": 5.0,
    },
    {
        "title": "Transformers, the Tech Behind LLMs | Deep Learning Chapter 5",
        "platform": "YouTube",
        "creator": "3Blue1Brown",
        "thumbnail_url": "https://img.youtube.com/vi/wjZofJX0v4M/maxresdefault.jpg",
        "category": "AI Engineering",
        "tags": ["Transformers", "Attention", "LLMs"],
        "difficulty": "Beginner",
        "duration": "27m",
        "url": "https://www.youtube.com/watch?v=wjZofJX0v4M",
        "rating": 5.0,
    },
    {
        "title": "Full Stack with FastAPI & React – Full Course",
        "platform": "YouTube",
        "creator": "freeCodeCamp.org",
        "thumbnail_url": "https://img.youtube.com/vi/lYjnKC53G8Q/maxresdefault.jpg",
        "category": "Full Stack",
        "tags": ["FastAPI", "React", "Python", "Full Stack"],
        "difficulty": "Beginner",
        "duration": "Full Course",
        "url": "https://www.youtube.com/watch?v=lYjnKC53G8Q",
        "rating": 4.8,
    },
    {
        "title": "FARM Stack Course – FastAPI, React & MongoDB",
        "platform": "YouTube",
        "creator": "freeCodeCamp.org",
        "thumbnail_url": "https://img.youtube.com/vi/PWG7NlUDVaA/maxresdefault.jpg",
        "category": "Full Stack",
        "tags": ["FastAPI", "React", "Docker", "APIs"],
        "difficulty": "Beginner",
        "duration": "57m",
        "url": "https://www.youtube.com/watch?v=PWG7NlUDVaA",
        "rating": 4.8,
    },
    {
        "title": "Striver's A2Z DSA Course Roadmap & Playlists",
        "platform": "YouTube",
        "creator": "take U forward (Striver)",
        "thumbnail_url": "https://img.youtube.com/vi/0bHoB32fuj0/maxresdefault.jpg",
        "category": "DSA & Interviews",
        "tags": ["DSA", "Algorithms", "Placements", "Coding Interviews"],
        "difficulty": "Beginner",
        "duration": "Series",
        "url": "https://www.youtube.com/watch?v=0bHoB32fuj0",
        "rating": 4.9,
    },
    {
        "title": "An Explanation of Microservices",
        "platform": "YouTube",
        "creator": "ByteByteGo",
        "thumbnail_url": "https://img.youtube.com/vi/mOD1S75idVY/maxresdefault.jpg",
        "category": "System Design",
        "tags": ["System Design", "Microservices", "Backend"],
        "difficulty": "Intermediate",
        "duration": "10m",
        "url": "https://www.youtube.com/watch?v=mOD1S75idVY",
        "rating": 4.8,
    },
    {
        "title": "Docker Tutorial for Beginners [Full 3-Hour Course]",
        "platform": "YouTube",
        "creator": "TechWorld with Nana",
        "thumbnail_url": "https://img.youtube.com/vi/3c-iBn73dDE/maxresdefault.jpg",
        "category": "DevOps",
        "tags": ["Docker", "Containers", "DevOps", "Deployment"],
        "difficulty": "Beginner",
        "duration": "3h",
        "url": "https://www.youtube.com/watch?v=3c-iBn73dDE",
        "rating": 4.9,
    },
    {
        "title": "150 Problem Sheet — Coding Foundations (3 Sprints)",
        "platform": "Practice Sheet",
        "creator": "Preparation Street",
        "thumbnail_url": "https://www.preparationstreet.com/favicon.ico",
        "category": "Coding Foundations",
        "tags": ["Beginner", "Loops & Patterns", "Number Theory", "Recursion", "Campus Placements"],
        "difficulty": "Beginner",
        "duration": "150 Problems (3 Sprints)",
        "url": "https://www.preparationstreet.com/home/150sheet",
        "rating": 4.9,
    },
]

SEED_JOBS = [
    {
        "title": "Junior AI / ML Engineer",
        "company": "Anthropic AI Ecosystem",
        "company_logo": "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=128&q=80",
        "location": "Remote / San Francisco",
        "type": "Full-time",
        "salary_range": "$120,000 - $160,000",
        "description": "Build high-throughput LLM evaluation pipelines, agent tool harnesses, and fine-tuning datasets.",
        "requirements": ["Proficiency in Python and PyTorch", "Experience with FastAPI or AsyncIO backend services", "Solid understanding of transformer architectures and embeddings"],
        "skills": ["Python", "PyTorch", "FastAPI", "RAG", "Docker", "Git"],
        "apply_url": "https://jobs.lever.co",
        "source": "curated"
    },
    {
        "title": "Full Stack & AI Systems Associate",
        "company": "Scale AI",
        "company_logo": "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=128&q=80",
        "location": "Remote / New York",
        "type": "Full-time",
        "salary_range": "$110,000 - $145,000",
        "description": "Develop full-stack human-in-the-loop interfaces, agent workflows, and telemetry systems.",
        "requirements": ["React, TypeScript, and modern CSS", "Python backend APIs (FastAPI/Postgres)", "Hands-on experience with LLM APIs"],
        "skills": ["TypeScript", "React", "Python", "FastAPI", "PostgreSQL", "Docker"],
        "apply_url": "https://jobs.lever.co",
        "source": "curated"
    }
]

SEED_COMMUNITIES = [
    {
        "name": "AI Engineering",
        "slug": "ai-engineering",
        "description": "Discussing LLMs, fine-tuning, RAG pipelines, and agent systems.",
        "track": "AI Engineering",
        "member_count": 1420
    },
    {
        "name": "DevOps & Cloud Native",
        "slug": "devops",
        "description": "Docker, Kubernetes, CI/CD, AWS, and modern infrastructure discussions.",
        "track": "DevOps",
        "member_count": 890
    },
    {
        "name": "Full Stack Developers",
        "slug": "full-stack",
        "description": "React, TypeScript, FastAPI, Node, and database architecture.",
        "track": "Full Stack",
        "member_count": 2150
    }
]

async def seed():
    print("[Seed] Connecting to database...")
    async with async_session_factory() as session:
        # 1. Creators
        for c in SEED_CREATORS:
            res = await session.execute(select(Creator).where(Creator.id == c["id"]))
            if not res.scalar_one_or_none():
                session.add(Creator(**c))
                print(f"[Seed] Added creator: {c['name']}")

        # 2. Communities
        for comm in SEED_COMMUNITIES:
            res = await session.execute(select(Community).where(Community.slug == comm["slug"]))
            if not res.scalar_one_or_none():
                session.add(Community(**comm))
                print(f"[Seed] Added community: {comm['name']}")

        # 3. Resources
        for r in SEED_RESOURCES:
            res = await session.execute(select(Resource).where(Resource.title == r["title"]))
            existing = res.scalar_one_or_none()
            if not existing:
                session.add(Resource(**r))
                print(f"[Seed] Added resource: {r['title']}")
            elif existing.url != r["url"]:
                existing.url = r["url"]
                print(f"[Seed] Updated resource URL: {r['title']}")

        # 4. Jobs
        for j in SEED_JOBS:
            res = await session.execute(select(Job).where(Job.title == j["title"]))
            if not res.scalar_one_or_none():
                session.add(Job(**j))
                print(f"[Seed] Added job: {j['title']}")

        await session.commit()
        print("[Seed] Successfully completed database seeding!")

if __name__ == "__main__":
    asyncio.run(seed())
