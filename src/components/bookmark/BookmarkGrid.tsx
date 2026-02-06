"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { BookmarkCard } from "./BookmarkCard";
import { FolderCard } from "./FolderCard";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronRight, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SearchBar } from "@/components/search/SearchBar";
import { useSearchParams, useRouter, usePathname } from "next/navigation";

interface BookmarkGridProps {
  collectionId: string;
  currentFolderId: string | null;
  collectionName?: string;
  collectionSlug?: string;
  refreshTrigger?: number;
  pageSize?: number;
}

interface Folder {
  id: string;
  name: string;
  icon?: string;
}

interface Bookmark {
  id: string;
  title: string;
  url: string;
  description?: string;
  icon?: string;
  isFeatured: boolean;
  collection?: { name: string; slug: string };
  folder?: { name: string; slug: string };
}

interface BreadcrumbItem {
  id: string;
  name: string;
}

interface SubfolderData {
  id: string;
  name: string;
  icon?: string;
  items: Array<FolderItem | BookmarkItem>;
  totalBookmarks: number;
  bookmarkCount: number;
}

interface FolderItem {
  type: "folder";
  id: string;
  name: string;
  icon?: string;
}

interface BookmarkItem {
  type: "bookmark";
  id: string;
  title: string;
  url: string;
  description?: string;
  icon?: string;
  isFeatured: boolean;
}

export function BookmarkGrid({
  collectionId,
  currentFolderId,
  collectionName = "Root",
  collectionSlug,
  refreshTrigger = 0,
  pageSize = 100,
}: BookmarkGridProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Content state
  const [currentBookmarks, setCurrentBookmarks] = useState<Bookmark[]>([]);
  const [subfolders, setSubfolders] = useState<SubfolderData[]>([]);
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[]>([]);

  // Loading states: initial load vs navigation
  const [initialLoading, setInitialLoading] = useState(true);
  const [navigating, setNavigating] = useState(false);

  // Search state
  const [searchResults, setSearchResults] = useState<Bookmark[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchScope, setSearchScope] = useState<"all" | "current">("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [inputValue, setInputValue] = useState("");
  const [totalResults, setTotalResults] = useState(0);
  const [currentEngine, setCurrentEngine] = useState("Bookmarks");
  const [enableSearch, setEnableSearch] = useState(true);

  // Content transition
  const [contentVisible, setContentVisible] = useState(true);
  const contentRef = useRef<HTMLDivElement>(null);

  const routeToFolderInCollection = useCallback(
    (slug: string, folderId?: string) => {
      const params = new URLSearchParams(searchParams.toString());
      slug ? params.set("collection", slug) : params.delete("collection");
      folderId ? params.set("folderId", folderId) : params.delete("folderId");
      router.push(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [searchParams, pathname, router]
  );

  // Fetch bookmark data with smooth transition
  const fetchBookmarkData = useCallback(
    async (folderId: string | null, isInitial = false) => {
      try {
        if (isInitial) {
          setInitialLoading(true);
        } else {
          // Fade out content before loading
          setContentVisible(false);
          setNavigating(true);
          // Small delay to let fade-out happen
          await new Promise((r) => setTimeout(r, 150));
        }

        const response = await fetch(
          `/api/collections/${collectionId}/bookmarks?` +
            `includeSubfolders=true` +
            (folderId ? `&folderId=${folderId}` : "")
        );

        if (!response.ok) throw new Error("Failed to fetch data");

        const data = await response.json();
        setCurrentBookmarks(data.currentBookmarks || []);
        setSubfolders(data.subfolders || []);

        // Fetch breadcrumbs
        if (folderId) {
          const pathResponse = await fetch(
            `/api/collections/${collectionId}/folders/${folderId}/path`
          );
          if (pathResponse.ok) {
            const pathData = await pathResponse.json();
            setBreadcrumbs(pathData);
          }
        } else {
          setBreadcrumbs([]);
        }
      } catch (error) {
        console.error("Get data failed:", error);
        setCurrentBookmarks([]);
        setSubfolders([]);
      } finally {
        setInitialLoading(false);
        setNavigating(false);
        // Fade content back in
        requestAnimationFrame(() => {
          setContentVisible(true);
        });
      }
    },
    [collectionId]
  );

  // Watch for route/collection changes
  useEffect(() => {
    if (collectionId) {
      const isFirst =
        currentBookmarks.length === 0 && subfolders.length === 0;
      fetchBookmarkData(currentFolderId, isFirst || initialLoading);
    }
  }, [collectionId, currentFolderId, refreshTrigger]);

  // Load search settings once
  useEffect(() => {
    const loadSearchSetting = async () => {
      try {
        const response = await fetch("/api/settings?group=feature");
        const data = await response.json();
        setEnableSearch(
          data.enableSearch === "true" || data.enableSearch === true
        );
      } catch {
        // Default to enabled
      }
    };
    loadSearchSetting();
  }, []);

  // Folder navigation with transition
  const handleFolderNavigation = useCallback(
    async (folderId: string | null) => {
      if (!collectionSlug) return;

      if (folderId === null) {
        setBreadcrumbs([]);
        routeToFolderInCollection(collectionSlug);
      } else {
        routeToFolderInCollection(collectionSlug, folderId);
      }

      await fetchBookmarkData(folderId);
    },
    [collectionSlug, routeToFolderInCollection, fetchBookmarkData]
  );

  // Search handler
  const performBookmarkSearch = useCallback(
    async (query: string, scope: "all" | "current", page: number = 1) => {
      setInputValue(query);

      if (!query.trim()) {
        setSearchResults([]);
        setInputValue("");
        setCurrentPage(1);
        setTotalPages(1);
        setTotalResults(0);
        return;
      }

      try {
        setIsSearching(true);
        const response = await fetch(
          `/api/search/bookmarks?` +
            `q=${encodeURIComponent(query)}` +
            `&scope=${scope}` +
            `&collectionId=${collectionId}` +
            `&page=${page}` +
            `&pageSize=${pageSize}`
        );
        const data = await response.json();
        setSearchResults(data.bookmarks || []);
        setTotalPages(Math.ceil(data.total / pageSize));
        setTotalResults(data.total);
        setCurrentPage(page);
      } catch {
        setSearchResults([]);
        setTotalResults(0);
      } finally {
        setIsSearching(false);
      }
    },
    [collectionId, pageSize]
  );

  const handlePageChange = (newPage: number) => {
    if (inputValue) {
      performBookmarkSearch(inputValue, searchScope, newPage);
    }
  };

  const hasSearchQuery = inputValue.trim().length > 0;
  const hasContent =
    currentBookmarks.length > 0 || subfolders.length > 0;

  // Initial loading: show skeleton
  if (!collectionId) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (initialLoading) {
    return (
      <div className="px-6 space-y-6">
        {enableSearch && (
          <div className="flex justify-center mt-4 mb-12">
            <Skeleton className="h-12 w-[600px] rounded-xl" />
          </div>
        )}
        <div className="flex items-center gap-2 mb-4">
          <Skeleton className="h-8 w-20 rounded-2xl" />
          <Skeleton className="h-8 w-24 rounded-2xl" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-6">
          {[...Array(12)].map((_, i) => (
            <Skeleton key={i} className="h-[90px] rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="px-6 space-y-6">
      {/* Search bar */}
      {enableSearch && (
        <div className="flex justify-center mt-4 mb-12">
          <SearchBar
            placeholder="Search bookmarks..."
            onSearch={performBookmarkSearch}
            currentEngine={currentEngine}
            onEngineChange={setCurrentEngine}
            currentCollection={searchScope}
            onCollectionChange={(scope) =>
              setSearchScope(scope as "all" | "current")
            }
          />
        </div>
      )}

      {/* Breadcrumb navigation - always visible when in a subfolder */}
      {currentFolderId && (
        <nav
          className="flex items-center gap-1 text-sm"
          aria-label="Breadcrumb"
        >
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleFolderNavigation(null)}
            className={cn(
              "h-8 px-2 gap-1 text-muted-foreground hover:text-foreground hover:bg-muted",
              "transition-colors duration-150"
            )}
          >
            <Home className="h-3.5 w-3.5" />
            <span>{collectionName}</span>
          </Button>

          {breadcrumbs.map((item, index) => (
            <div key={item.id} className="flex items-center gap-1">
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50" />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleFolderNavigation(item.id)}
                className={cn(
                  "h-8 px-2 transition-colors duration-150",
                  currentFolderId === item.id
                    ? "text-foreground font-medium"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                )}
              >
                {item.name}
              </Button>
            </div>
          ))}
        </nav>
      )}

      {/* Content area with transition */}
      <div
        ref={contentRef}
        className={cn(
          "transition-all duration-200 ease-out",
          contentVisible && !navigating
            ? "opacity-100 translate-y-0"
            : "opacity-0 translate-y-1"
        )}
      >
        {/* Navigating indicator (subtle, overlays content area) */}
        {navigating && (
          <div className="flex items-center justify-center py-12">
            <div className="flex items-center gap-3 text-muted-foreground">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-muted-foreground border-t-transparent" />
              <span className="text-sm">Loading...</span>
            </div>
          </div>
        )}

        {!navigating && (
          <>
            {/* Search results */}
            {isSearching ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-6">
                {[...Array(6)].map((_, i) => (
                  <Skeleton key={i} className="h-[90px] rounded-2xl" />
                ))}
              </div>
            ) : searchResults.length > 0 ? (
              <div className="space-y-4">
                <h2 className="text-xl font-semibold">
                  {"Search results"} ({totalResults})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-6">
                  {searchResults.map((bookmark) => (
                    <BookmarkCard
                      key={bookmark.id}
                      title={bookmark.title}
                      url={bookmark.url}
                      description={bookmark.description}
                      icon={bookmark.icon}
                      isFeatured={bookmark.isFeatured}
                      collection={bookmark.collection}
                      folder={bookmark.folder}
                    />
                  ))}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-center gap-4 pt-4">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePageChange(currentPage - 1)}
                      disabled={currentPage === 1}
                    >
                      Previous
                    </Button>
                    <span className="text-sm text-muted-foreground">
                      Page {currentPage} of {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePageChange(currentPage + 1)}
                      disabled={currentPage === totalPages}
                    >
                      Next
                    </Button>
                  </div>
                )}
              </div>
            ) : hasSearchQuery ? (
              <div className="text-center text-muted-foreground py-16">
                <p className="text-lg">No results found</p>
                <p className="text-sm mt-1">
                  {"Try adjusting your search terms"}
                </p>
              </div>
            ) : (
              /* Normal folder/bookmark content */
              <div className="space-y-12">
                {/* Current folder bookmarks */}
                {currentBookmarks.length > 0 && (
                  <div className="space-y-4">
                    {subfolders.length > 0 && (
                      <h2 className="text-xl font-semibold">
                        {currentFolderId
                          ? breadcrumbs[breadcrumbs.length - 1]?.name
                          : collectionName}
                      </h2>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-6">
                      {currentBookmarks.map((bookmark) => (
                        <BookmarkCard
                          key={bookmark.id}
                          title={bookmark.title}
                          url={bookmark.url}
                          description={bookmark.description}
                          icon={bookmark.icon}
                          isFeatured={bookmark.isFeatured}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Subfolders and their contents */}
                {subfolders.map((subfolder) => (
                  <div key={subfolder.id} className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-semibold">
                        {subfolder.name}
                      </h3>
                      {subfolder.items.length > 50 && (
                        <Button
                          variant="ghost"
                          onClick={() =>
                            handleFolderNavigation(subfolder.id)
                          }
                          className="text-green-600 hover:text-green-600"
                        >
                          View all
                          <ChevronRight className="ml-1 h-4 w-4" />
                        </Button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-6">
                      {subfolder.items.slice(0, 50).map((item) =>
                        item.type === "folder" ? (
                          <FolderCard
                            key={item.id}
                            name={item.name}
                            icon={item.icon}
                            onClick={() =>
                              handleFolderNavigation(item.id)
                            }
                          />
                        ) : (
                          <BookmarkCard
                            key={item.id}
                            title={item.title}
                            url={item.url}
                            description={item.description}
                            icon={item.icon}
                            isFeatured={item.isFeatured}
                          />
                        )
                      )}
                    </div>
                  </div>
                ))}

                {/* Empty state */}
                {!hasContent && (
                  <div className="text-center text-muted-foreground py-16">
                    <p className="text-lg">No bookmarks yet</p>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
