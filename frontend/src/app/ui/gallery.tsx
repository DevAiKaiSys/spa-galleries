"use client";

import { useEffect, useRef, useState } from "react";
import { useInView } from "react-intersection-observer";
import { ImageItem } from "../data/images";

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
    <div className="relative dark:bg-gray-900 dark:text-white min-h-screen p-4">
      <h1 className="text-2xl font-bold mb-6">
        📸 Image Gallery with Hashtags
      </h1>

      {filters.size > 0 && (
        <div className="sticky top-0 bg-white dark:bg-gray-800 shadow-md z-10 p-4 backdrop-blur-md bg-opacity-50 mb-6">
          <div className="text-center">
            <p className="text-lg">
              🔎 กำลังกรองด้วยคำว่า{" "}
              <span className="font-semibold text-blue-600">
                #{[...filters].join(", ")}
              </span>
            </p>
            <button
              onClick={resetFilters}
              className="mt-2 px-4 py-1 bg-red-500 text-white rounded hover:bg-red-600 dark:bg-red-700 dark:hover:bg-red-600"
            >
              ล้างตัวกรอง
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {columns.map((columnImages, colIndex) => (
          <div key={colIndex} className="flex flex-col gap-4">
            {columnImages.map((img) => (
              <div
                key={img.id}
                className="relative overflow-hidden rounded-lg shadow-md dark:bg-gray-800"
              >
                <img src={img.url} alt="" className="w-full h-auto object-cover" />

                {/* <div className="absolute top-2 left-2 bg-black bg-opacity-60 text-white px-2 py-1 rounded text-sm font-semibold">
                  ID: {img.id}
                </div> */}

                <div className="absolute bottom-0 left-0 right-0 p-2 flex flex-wrap gap-2">
                  {img.keywords.map((k) => (
                    <button
                      key={k}
                      onClick={() => handleKeywordClick(k)}
                      className={`px-2 py-1 text-xs rounded text-white ${filters.has(k)
                        ? "bg-blue-600 dark:bg-blue-700"
                        : "bg-gray-700 dark:bg-gray-600"
                        }`}
                    >
                      #{k}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>

      {totalImages === 0 && !loading && (
        <p className="text-center mt-10">ไม่พบรูป</p>
      )}

      <div ref={ref} className="h-20 flex items-center justify-center">
        {loading && <p className="text-center">กำลังโหลด...</p>}
      </div>

      <button
        onClick={scrollToTop}
        className="fixed bottom-4 right-4 p-3 bg-blue-500 text-white rounded-full shadow-lg hover:bg-blue-600 focus:outline-none z-20"
      >
        ↑
      </button>
    </div>
  );
}
