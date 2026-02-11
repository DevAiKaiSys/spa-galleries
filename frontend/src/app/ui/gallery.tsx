"use client";

import { useEffect, useRef, useState } from "react";
import { useInView } from "react-intersection-observer";
import { ImageItem } from "../data/images";
import Image from "next/image";

// Helper function to extract width/height from placehold.co URL
// URL format: https://placehold.co/200x150
const getImageDimensions = (url: string): { width: number, height: number } => {
  try {
    const match = url.match(/\/(\d+)x(\d+)/);
    if (match) {
      return {
        width: parseInt(match[1], 10),
        height: parseInt(match[2], 10)
      };
    }
  } catch (e) {
    console.warn("Failed to parse image dimensions", url);
  }
  return { width: 300, height: 200 }; // Fallback
};

interface KeywordListProps {
  keywords: string[];
  activeFilters: Set<string>;
  onKeywordClick: (keyword: string) => void;
}

const KeywordList = ({ keywords, activeFilters, onKeywordClick }: KeywordListProps) => {
  const [isExpanded, setIsExpanded] = useState(false);

  // Sort keywords: active filters first, then alphabetical
  const sortedKeywords = [...keywords].sort((a, b) => {
    const aActive = activeFilters.has(a);
    const bActive = activeFilters.has(b);
    if (aActive && !bActive) return -1;
    if (!aActive && bActive) return 1;
    return a.localeCompare(b);
  });

  const visibleCount = isExpanded ? sortedKeywords.length : 4;
  const visibleKeywords = sortedKeywords.slice(0, visibleCount);
  const hiddenCount = sortedKeywords.length - visibleCount;

  return (
    <div className="flex flex-wrap gap-1.5 content-start">
      {visibleKeywords.map((k) => (
        <button
          key={k}
          onClick={(e) => {
            e.stopPropagation();
            onKeywordClick(k);
          }}
          className={`px-2 py-0.5 text-[10px] sm:text-[11px] font-medium uppercase tracking-wide rounded-md backdrop-blur-md border border-white/10 transition-all hover:bg-white hover:text-black ${activeFilters.has(k)
              ? "bg-blue-600/90 text-white border-blue-500 shadow-blue-500/20 shadow-sm"
              : "bg-black/40 text-gray-200 hover:scale-105"
            }`}
        >
          #{k}
        </button>
      ))}

      {hiddenCount > 0 && !isExpanded && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setIsExpanded(true);
          }}
          className="px-1.5 py-0.5 text-[9px] font-bold text-gray-300 bg-white/10 hover:bg-white/20 rounded-md backdrop-blur-sm border border-white/5 transition-colors"
        >
          +{hiddenCount}
        </button>
      )}

      {isExpanded && sortedKeywords.length > 4 && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setIsExpanded(false);
          }}
          className="px-1.5 py-0.5 text-[10px] text-gray-400 hover:text-white transition-colors"
        >
          Show less
        </button>
      )}
    </div>
  );
};

export default function Gallery() {
  const [allImages, setAllImages] = useState<ImageItem[]>([]);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState<boolean>(false);
  const [seenIds, setSeenIds] = useState<Set<number>>(new Set());
  const isInitialMount = useRef(true);
  const abortControllerRef = useRef<AbortController | null>(null);

  const { ref, inView } = useInView({
    threshold: 0,
    rootMargin: '200px',
  });

  const perPage = parseInt(process.env.NEXT_PUBLIC_IMAGES_PER_PAGE || "12", 10);

  // Number of columns (responsive)
  const getColumnCount = () => {
    if (typeof window === 'undefined') return 4;
    if (window.innerWidth < 640) return 1;
    if (window.innerWidth < 768) return 2;
    if (window.innerWidth < 1024) return 3;
    return 4;
  };

  const [columnCount, setColumnCount] = useState(getColumnCount());

  useEffect(() => {
    const handleResize = () => {
      setColumnCount(getColumnCount());
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Distribute images into columns (round-robin style)
  const distributeToColumns = (images: ImageItem[], cols: number) => {
    const columns: ImageItem[][] = Array.from({ length: cols }, () => []);
    images.forEach((img, index) => {
      const colIndex = index % cols; // วนใส่ทีละคอลัมน์
      columns[colIndex].push(img);
    });
    return columns;
  };

  // Load images when filters change or on initial mount
  useEffect(() => {
    // Cancel any ongoing request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    if (isInitialMount.current) {
      isInitialMount.current = false;
      loadMore();
    } else {
      // Clear everything and restart from page 1
      setLoading(false);
      setAllImages([]);
      setSeenIds(new Set());
      setPage(1);

      // Small delay to ensure state is cleared before fetching
      const timeoutId = setTimeout(() => {
        loadMoreWithPage(1);
      }, 50);

      return () => clearTimeout(timeoutId);
    }
  }, [filters]);

  const loadMoreWithPage = async (pageNum: number) => {
    // Cancel previous request if exists
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    // Create new AbortController for this request
    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    setLoading(true);

    try {
      const filterParam =
        filters.size > 0 ? `&filter=${[...filters].join(",")}` : "";
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/images?page=${pageNum}&perPage=${perPage}${filterParam}`,
        { signal: abortController.signal }
      );

      // Check if request was aborted
      if (abortController.signal.aborted) {
        return;
      }

      const data: ImageItem[] = await response.json();

      // For page 1, don't filter by seenIds (start fresh)
      const uniqueData = pageNum === 1 ? data : data.filter((img) => !seenIds.has(img.id));

      setSeenIds(
        (prev) => {
          // For page 1, replace seenIds completely
          if (pageNum === 1) {
            console.log(data);
            console.log(uniqueData);
            return new Set(uniqueData.map((img) => img.id));
          }
          // For other pages, add to existing seenIds
          return new Set([...prev, ...uniqueData.map((img) => img.id)]);
        }
      );

      if (uniqueData.length > 0) {
        setAllImages((prev) => pageNum === 1 ? uniqueData : [...prev, ...uniqueData]);
      }

      setPage(pageNum + 1);
    } catch (error: any) {
      // Ignore abort errors
      if (error.name === 'AbortError') {
        console.log('Request aborted');
        return;
      }
      console.error("Error loading images:", error);
    } finally {
      // Only set loading to false if this request wasn't aborted
      if (!abortController.signal.aborted) {
        setLoading(false);
        abortControllerRef.current = null;
      }
    }
  };

  const loadMore = async () => {
    loadMoreWithPage(page);
  };

  useEffect(() => {
    if (inView && !loading && allImages.length > 0) {
      loadMore();
    }
  }, [inView, loading, allImages.length]);

  const handleKeywordClick = (keyword: string) => {
    setFilters((prevFilters) => {
      const newFilters = new Set(prevFilters);
      if (newFilters.has(keyword)) {
        newFilters.delete(keyword);
      } else {
        newFilters.add(keyword);
      }
      return newFilters;
    });
  };

  const resetFilters = () => {
    // Don't abort here, let the useEffect handle it when filters change
    setFilters(new Set());
  };

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  const totalImages = allImages.length;

  // Distribute all images into columns
  const columns = distributeToColumns(allImages, columnCount);

  return (
    <div className="relative min-h-screen bg-gray-50 dark:bg-[#0f0f0f] text-gray-900 dark:text-gray-100 p-4 sm:p-8 font-sans transition-colors duration-300">
      <div className="max-w-7xl mx-auto">
        <header className="flex flex-col items-center mb-10 mt-4">
          <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-violet-600 dark:from-blue-400 dark:to-violet-400 drop-shadow-sm">
            Gallery
          </h1>
          <p className="text-gray-500 dark:text-gray-400 mt-2 font-medium">
            Explore our curated collection
          </p>
        </header>

        {filters.size > 0 && (
          <div className="sticky top-4 z-20 mb-8 flex justify-center w-full pointer-events-none">
            <div className="pointer-events-auto bg-white/80 dark:bg-gray-800/80 backdrop-blur-xl border border-white/20 dark:border-gray-700/50 shadow-xl rounded-full px-6 py-3 flex items-center gap-4 transition-all hover:scale-105">
              <div className="flex items-center gap-2 text-sm">
                <span className="text-gray-500 dark:text-gray-400">Filtering by:</span>
                <div className="flex gap-1">
                  {[...filters].map(f => (
                    <span key={f} className="font-semibold text-blue-600 dark:text-blue-400">#{f}</span>
                  ))}
                </div>
              </div>
              <div className="w-px h-4 bg-gray-300 dark:bg-gray-600 mx-1" />
              <button
                onClick={resetFilters}
                className="text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300 font-bold text-xs uppercase tracking-wider transition-colors"
              >
                Clear
              </button>
            </div>
          </div>
        )}


        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {columns.map((columnImages, colIndex) => (
            <div key={colIndex} className="flex flex-col gap-6">
              {columnImages.map((img) => (
                <div
                  key={img.id}
                  className="group relative break-inside-avoid rounded-2xl overflow-hidden shadow-sm hover:shadow-2xl transition-all duration-300 bg-gray-200 dark:bg-gray-800"
                >
                  {(() => {
                    const { width, height } = getImageDimensions(img.url);
                    return (
                      <Image
                        src={img.url}
                        alt={`Image ${img.id}`}
                        width={width}
                        height={height}
                        className="w-full h-auto object-cover transition-transform duration-700 ease-in-out group-hover:scale-110"
                        placeholder="blur"
                        blurDataURL="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=" // Gray placeholder
                        sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
                      />
                    );
                  })()}

                  {/* Overlay Gradient */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent opacity-100 sm:opacity-40 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-3 sm:p-4">
                    <div className="transform translate-y-0 transition-transform duration-300 w-full">
                      <KeywordList
                        keywords={img.keywords}
                        activeFilters={filters}
                        onKeywordClick={handleKeywordClick}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>

        {totalImages === 0 && !loading && (
          <p className="text-center mt-10">ไม่พบรูป</p>
        )}

        <div ref={ref} className="py-10 flex flex-col items-center justify-center w-full">
          {loading && (
            <div className="flex gap-2">
              <div className="w-3 h-3 rounded-full bg-blue-500 animate-bounce [animation-delay:-0.3s]"></div>
              <div className="w-3 h-3 rounded-full bg-blue-500 animate-bounce [animation-delay:-0.15s]"></div>
              <div className="w-3 h-3 rounded-full bg-blue-500 animate-bounce"></div>
            </div>
          )}
        </div>

        <button
          onClick={scrollToTop}
          className="fixed bottom-8 right-8 p-4 bg-white/10 dark:bg-black/20 backdrop-blur-md border border-white/20 dark:border-gray-700 text-gray-800 dark:text-white rounded-full shadow-2xl hover:bg-white/20 hover:scale-110 active:scale-95 transition-all duration-300 group z-50"
          aria-label="Scroll to top"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 group-hover:-translate-y-1 transition-transform duration-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 10l7-7m0 0l7 7m-7-7v18" />
          </svg>
        </button>

      </div>
    </div>
  );
}
