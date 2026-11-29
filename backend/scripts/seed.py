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
    }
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
    }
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
            if not res.scalar_one_or_none():
                session.add(Resource(**r))
                print(f"[Seed] Added resource: {r['title']}")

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
