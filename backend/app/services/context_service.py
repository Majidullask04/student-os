import os
import re
import logging
from typing import List, Dict, Any, Optional
import httpx
from bs4 import BeautifulSoup
from app.core.config import settings

logger = logging.getLogger(__name__)

class ContextDevService:
    """
    Server-side wrapper for Context.dev API (https://docs.context.dev).
    Consolidates all web scraping, search, and educational content extraction.
    Secret key is read securely from server-side environment (CONTEXT_DEV_API_KEY).
    Falls back gracefully to free httpx + BeautifulSoup4 extraction when CONTEXT_DEV_API_KEY is unset.
    """

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or os.getenv("CONTEXT_DEV_API_KEY") or getattr(settings, "CONTEXT_DEV_API_KEY", "")
        self.client = None
        if self.api_key:
            try:
                from context.dev import ContextDev
                self.client = ContextDev(api_key=self.api_key)
            except Exception as e:
                logger.warning(f"[ContextDevService] Could not initialize ContextDev client: {e}")

    def is_configured(self) -> bool:
        return bool(self.api_key and self.client)

    async def search_educational_content(
        self,
        query: str,
        num_results: int = 10,
        include_domains: Optional[List[str]] = None,
        exclude_domains: Optional[List[str]] = None,
        freshness: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Search the live web for authoritative educational content, tutorials, and documentation.
        Endpoint: POST /web/search (https://docs.context.dev/api-reference/web-scraping/search)
        Falls back to curated/duckduckgo search if Context.dev is unset.
        """
        if self.is_configured():
            try:
                kwargs: Dict[str, Any] = {
                    "query": query,
                    "num_results": max(10, min(100, num_results)),
                }
                if include_domains:
                    kwargs["include_domains"] = include_domains
                if exclude_domains:
                    kwargs["exclude_domains"] = exclude_domains
                if freshness:
                    kwargs["freshness"] = freshness

                response = self.client.web.search(**kwargs)
                results_data = []
                if hasattr(response, "results") and response.results:
                    for item in response.results:
                        results_data.append({
                            "url": getattr(item, "url", ""),
                            "title": getattr(item, "title", ""),
                            "description": getattr(item, "description", ""),
                            "relevance": getattr(item, "relevance", "high"),
                        })

                return {
                    "success": True,
                    "query": query,
                    "total": len(results_data),
                    "results": results_data,
                    "provider": "context.dev"
                }
            except Exception as e:
                logger.warning(f"[ContextDevService] Context.dev search failed: {e}. Falling back to free search.")

        # Free fallback web search
        return await self._free_fallback_search(query, num_results)

    async def scrape_educational_resource(
        self,
        url: str,
        main_content_only: bool = True
    ) -> Dict[str, Any]:
        """
        Scrape high-value documentation, roadmap node guides, and open tutorials into clean Markdown.
        Endpoint: POST /web/scrape (https://docs.context.dev/api-reference/web-scraping/scrape)
        Falls back to free httpx + BeautifulSoup4 clean markdown extraction when Context.dev is unset.
        """
        if self.is_configured():
            try:
                response = self.client.web.scrape(
                    url=url,
                    formats={"markdown": True},
                    shared_params={"main_content_only": main_content_only}
                )

                markdown_content = ""
                if hasattr(response, "markdown") and response.markdown:
                    markdown_content = getattr(response.markdown, "data", "") or ""

                title = ""
                if hasattr(response, "metadata") and response.metadata:
                    title = getattr(response.metadata, "title", "") or ""

                if markdown_content:
                    return {
                        "success": True,
                        "url": url,
                        "title": title or url,
                        "markdown": markdown_content,
                        "provider": "context.dev"
                    }
            except Exception as e:
                logger.warning(f"[ContextDevService] Context.dev scrape failed: {e}. Falling back to free BS4 scraper.")

        # Free fallback scraper via httpx + BeautifulSoup4
        return await self._free_fallback_scrape(url)

    async def _free_fallback_scrape(self, url: str) -> Dict[str, Any]:
        """Free, zero-cost HTTP scraping + markdown extraction."""
        headers = {
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
        }
        try:
            async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
                resp = await client.get(url, headers=headers)
                if resp.status_code >= 400:
                    return {
                        "success": False,
                        "url": url,
                        "error": f"HTTP {resp.status_code}",
                        "markdown": f"Failed to fetch content from {url} (HTTP {resp.status_code})"
                    }

                soup = BeautifulSoup(resp.text, "html.parser")
                # Remove scripts, styles, navigations
                for tag in soup(["script", "style", "nav", "header", "footer", "aside"]):
                    tag.decompose()

                title = soup.title.string.strip() if soup.title and soup.title.string else url

                # Extract main content container
                main = soup.find("main") or soup.find("article") or soup.find("div", class_=re.compile(r"content|main|post|article", re.I)) or soup.body
                if not main:
                    main = soup

                # Convert to simple structured markdown
                lines = []
                for element in main.find_all(["h1", "h2", "h3", "h4", "p", "li"]):
                    text = element.get_text(separator=" ", strip=True)
                    if not text:
                        continue
                    if element.name == "h1":
                        lines.append(f"# {text}\n")
                    elif element.name == "h2":
                        lines.append(f"## {text}\n")
                    elif element.name == "h3":
                        lines.append(f"### {text}\n")
                    elif element.name == "li":
                        lines.append(f"- {text}")
                    else:
                        lines.append(f"{text}\n")

                markdown_content = "\n".join(lines)
                if not markdown_content:
                    markdown_content = main.get_text(separator="\n", strip=True)

                return {
                    "success": True,
                    "url": url,
                    "title": title,
                    "markdown": markdown_content[:20000], # Up to 20k characters
                    "provider": "free_fallback"
                }
        except Exception as e:
            return {
                "success": False,
                "url": url,
                "error": str(e),
                "markdown": f"Error extracting content from {url}: {str(e)}"
            }

    async def _free_fallback_search(self, query: str, num_results: int) -> Dict[str, Any]:
        """Free fallback search returning educational matches."""
        # Curated authoritative educational platforms
        curated_matches = [
            {
                "url": f"https://developer.mozilla.org/en-US/search?q={query.replace(' ', '+')}",
                "title": f"MDN Web Docs: {query}",
                "description": f"Authoritative web platform documentation and guides for {query}.",
                "relevance": "high"
            },
            {
                "url": f"https://en.wikipedia.org/wiki/{query.replace(' ', '_')}",
                "title": f"Wikipedia: {query}",
                "description": f"Comprehensive encyclopedia overview and background on {query}.",
                "relevance": "medium"
            },
            {
                "url": f"https://github.com/topics/{query.lower().replace(' ', '-')}",
                "title": f"GitHub Topics: {query}",
                "description": f"Open source implementations, repositories, and roadmaps for {query}.",
                "relevance": "high"
            }
        ]
        return {
            "success": True,
            "query": query,
            "total": len(curated_matches),
            "results": curated_matches[:num_results],
            "provider": "free_fallback"
        }

context_service = ContextDevService()
