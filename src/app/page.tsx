"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { WebsiteSidebar } from "@/components/website/sidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { BookmarkGrid } from "@/components/bookmark/BookmarkGrid";
import { Header } from "@/components/website/header";
import { Footer } from "@/components/website/footer";
import { TopBanner } from "@/components/website/top-banner";
import { GetStarted } from "@/components/website/get-started";
import { BackToTop } from "@/components/website/back-to-top";
import { Skeleton } from "@/components/ui/skeleton";
import { Collection } from "@prisma/client";

function PageSkeleton() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <div className="flex flex-1">
        {/* Sidebar skeleton */}
        <div className="w-[260px] border-r bg-[#F9F9F9] p-4 space-y-4 hidden md:block">
          <Skeleton className="h-[60px] w-full" />
          <div className="space-y-2 mt-6">
            {[...Array(6)].map((_, i) => (
              <Skeleton key={i} className="h-8 w-full rounded-md" />
            ))}
          </div>
        </div>
        {/* Main content skeleton */}
        <div className="flex-1 flex flex-col">
          <div className="h-16 border-b flex items-center px-4">
            <Skeleton className="h-8 w-8 rounded" />
          </div>
          <div className="flex-1 p-6 space-y-6">
            <div className="flex justify-center">
              <Skeleton className="h-12 w-[600px] rounded-xl" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-6 mt-12">
              {[...Array(12)].map((_, i) => (
                <Skeleton key={i} className="h-[90px] rounded-2xl" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SearchParamsComponent() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const collectionSlug = searchParams.get("collection");

  const [isLoading, setIsLoading] = useState(true);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>("");
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [collectionName, setCollectionName] = useState<string>("");
  const [collections, setCollections] = useState<Collection[]>([]);
  const router = useRouter();
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const routeToFolderInCollection = useCallback(
    (collection: Collection, folderId?: string | null) => {
      const currentSearchParams = new URLSearchParams(searchParams.toString());
      collection?.slug
        ? currentSearchParams.set("collection", collection.slug)
        : currentSearchParams.delete("collection");
      folderId
        ? currentSearchParams.set("folderId", folderId)
        : currentSearchParams.delete("folderId");
      router.push(`${pathname}?${currentSearchParams.toString()}`);
    },
    [searchParams, pathname, router]
  );

  // Fetch collections only once on mount, handle folder from URL separately
  useEffect(() => {
    const folderId = searchParams.get("folderId");
    setCurrentFolderId(folderId);

    const fetchCollectionsAndSetDefault = async () => {
      try {
        setIsLoading(true);
        const response = await fetch("/api/collections?publicOnly=true");
        const data = await response.json();
        setCollections(data);

        if (collectionSlug) {
          const currentCollection = data.find(
            (c: Collection) => c.slug === collectionSlug
          );
          if (currentCollection) {
            setSelectedCollectionId(currentCollection.id);
            setCollectionName(currentCollection.name);
          }
        } else {
          const defaultCollection = data[0];
          setSelectedCollectionId(defaultCollection?.id ?? "");
          setCollectionName(defaultCollection?.name ?? "");
        }
      } catch (error) {
        console.error("Failed to fetch collections:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchCollectionsAndSetDefault();
  }, [searchParams, collectionSlug]);

  const handleCollectionChange = useCallback(
    (id: string) => {
      const collection = collections.find((c) => c.id === id);
      if (!collection) return;

      setSelectedCollectionId(id);
      setCollectionName(collection.name || "");
      setCurrentFolderId(null);

      routeToFolderInCollection(collection);
    },
    [collections, routeToFolderInCollection]
  );

  const handleFolderSelect = useCallback(
    (id: string | null) => {
      const collection = collections.find(
        (c) => c.id === selectedCollectionId
      );
      if (!collection) return;

      routeToFolderInCollection(collection, id);
      setCurrentFolderId(id);
    },
    [collections, selectedCollectionId, routeToFolderInCollection]
  );

  const refreshData = useCallback(async () => {
    if (selectedCollectionId) {
      setRefreshTrigger((prev) => prev + 1);
    }
  }, [selectedCollectionId]);

  // Show skeleton layout instead of a spinner
  if (isLoading && !collections.length) {
    return <PageSkeleton />;
  }

  if (!selectedCollectionId && !collectionSlug) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <div className="flex flex-1">
          <SidebarProvider>
            <GetStarted />
          </SidebarProvider>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <TopBanner />
      <div className="flex flex-1">
        <SidebarProvider>
          <WebsiteSidebar
            selectedCollectionId={selectedCollectionId}
            currentFolderId={currentFolderId}
            onCollectionChange={handleCollectionChange}
            onFolderSelect={handleFolderSelect}
          />
          <div className="flex flex-1 flex-col">
            <Header
              selectedCollectionId={selectedCollectionId}
              currentFolderId={currentFolderId}
              onBookmarkAdded={refreshData}
            />
            <div className="flex-1 overflow-y-auto">
              <BookmarkGrid
                key={selectedCollectionId}
                collectionId={selectedCollectionId}
                currentFolderId={currentFolderId}
                collectionName={collectionName}
                collectionSlug={
                  collections.find((c) => c.id === selectedCollectionId)
                    ?.slug || ""
                }
                refreshTrigger={refreshTrigger}
              />
            </div>
            <Footer />
          </div>
          <BackToTop />
        </SidebarProvider>
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SearchParamsComponent />
    </Suspense>
  );
}
