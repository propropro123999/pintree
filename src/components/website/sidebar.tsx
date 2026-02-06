"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarGroup,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
} from "@/components/ui/sidebar";
import { ChevronRight, Folder, FolderOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import Image from "next/image";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { useSettingImages } from "@/hooks/useSettingImages";
import { useSearchParams, useRouter, usePathname } from "next/navigation";

interface Collection {
  id: string;
  name: string;
  isPublic: boolean;
  slug: string;
}

interface FolderNode {
  id: string;
  name: string;
  icon?: string;
  level: number;
  children: FolderNode[];
}

interface WebsiteSidebarProps {
  onFolderSelect?: (folderId: string | null) => void;
  onCollectionChange?: (collectionId: string) => void;
  selectedCollectionId: string;
  currentFolderId: string | null;
}

// Animated collapsible wrapper for folder children
function AnimatedCollapse({
  open,
  children,
}: {
  open: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | undefined>(open ? undefined : 0);
  const [overflow, setOverflow] = useState(open ? "visible" : "hidden");
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }

    const el = ref.current;
    if (!el) return;

    if (open) {
      const scrollH = el.scrollHeight;
      setHeight(scrollH);
      setOverflow("hidden");
      const timer = setTimeout(() => {
        setHeight(undefined);
        setOverflow("visible");
      }, 200);
      return () => clearTimeout(timer);
    } else {
      // Set to current height first, then collapse to 0
      setHeight(el.scrollHeight);
      setOverflow("hidden");
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setHeight(0);
        });
      });
    }
  }, [open]);

  return (
    <div
      ref={ref}
      style={{
        height: height !== undefined ? `${height}px` : "auto",
        overflow,
        transition: "height 200ms ease-out, opacity 200ms ease-out",
        opacity: open ? 1 : 0,
      }}
    >
      {children}
    </div>
  );
}

export function WebsiteSidebar({
  onFolderSelect,
  onCollectionChange,
  selectedCollectionId,
  currentFolderId,
}: WebsiteSidebarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [collections, setCollections] = useState<Collection[]>([]);
  const [folderTree, setFolderTree] = useState<FolderNode[]>([]);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    new Set()
  );
  const [folders, setFolders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const { images, isLoading } = useSettingImages("logoUrl");

  // Fetch collections
  useEffect(() => {
    const fetchCollections = async () => {
      try {
        setLoading(true);
        const response = await fetch("/api/collections?publicOnly=true");
        const data = await response.json();

        if (!Array.isArray(data)) {
          setCollections([]);
          return;
        }

        setCollections(data);

        if (data.length > 0 && !selectedCollectionId) {
          onCollectionChange?.(data[0].id);
        }
      } catch {
        setCollections([]);
      } finally {
        setLoading(false);
      }
    };
    fetchCollections();
  }, []);

  // Fetch folder tree
  useEffect(() => {
    if (selectedCollectionId) {
      const fetchFolders = async () => {
        try {
          const response = await fetch(
            `/api/collections/${selectedCollectionId}/folders?all=true`
          );
          const data = await response.json();
          setFolders(data);
          setFolderTree(buildFolderTree(data));
        } catch {
          // Silently handle
        }
      };
      fetchFolders();
    }
  }, [selectedCollectionId]);

  // Expand parent folders when currentFolderId changes
  useEffect(() => {
    if (currentFolderId && folders.length > 0) {
      const expandParentFolders = (folderId: string) => {
        const folder = folders.find((f) => f.id === folderId);
        if (folder?.parentId) {
          setExpandedFolders((prev) => {
            const next = new Set(prev);
            next.add(folder.parentId!);
            return next;
          });
          expandParentFolders(folder.parentId);
        }
      };

      setExpandedFolders((prev) => {
        const next = new Set(prev);
        next.add(currentFolderId);
        return next;
      });
      expandParentFolders(currentFolderId);
    }

    // Auto-expand single root folder
    const rootFolders = folders.filter((folder) => !folder.parentId);
    if (!currentFolderId && rootFolders.length === 1) {
      setExpandedFolders(new Set([rootFolders[0].id]));
    }
  }, [currentFolderId, folders]);

  const buildFolderTree = useCallback((folders: any[]): FolderNode[] => {
    const folderMap = new Map();

    folders.forEach((folder) => {
      folderMap.set(folder.id, {
        ...folder,
        children: [],
        level: 0,
        path: [],
      });
    });

    const calculateLevel = (
      folderId: string,
      visited = new Set<string>()
    ): number => {
      if (visited.has(folderId)) return 0;

      const folder = folderMap.get(folderId);
      if (!folder) return 0;
      if (folder.level !== 0) return folder.level;

      visited.add(folderId);
      folder.level = !folder.parentId
        ? 0
        : calculateLevel(folder.parentId, visited) + 1;
      visited.delete(folderId);
      return folder.level;
    };

    folders.forEach((folder) => calculateLevel(folder.id));

    const rootFolders: FolderNode[] = [];
    folders.forEach((folder) => {
      const node = folderMap.get(folder.id);
      if (folder.parentId) {
        const parent = folderMap.get(folder.parentId);
        if (parent) {
          parent.children.push(node);
        } else {
          rootFolders.push(node);
        }
      } else {
        rootFolders.push(node);
      }
    });

    return rootFolders;
  }, []);

  const toggleFolder = useCallback((folderId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  }, []);

  const handleFolderSelect = useCallback(
    (folderId: string) => {
      // Toggle expand for folders with children
      const hasChildren = folders.some((f) => f.parentId === folderId);
      if (hasChildren) {
        setExpandedFolders((prev) => {
          const next = new Set(prev);
          if (next.has(folderId)) {
            next.delete(folderId);
          } else {
            next.add(folderId);
          }
          return next;
        });
      }

      if (onFolderSelect) {
        onFolderSelect(folderId);
      } else {
        const currentSearchParams = new URLSearchParams(
          searchParams.toString()
        );
        currentSearchParams.set("folderId", folderId);
        router.push(`${pathname}?${currentSearchParams.toString()}`, {
          scroll: false,
        });
      }
    },
    [folders, onFolderSelect, searchParams, pathname, router]
  );

  const renderFolderTree = (folderNodes: FolderNode[]) => {
    return folderNodes.map((folder) => {
      const isSelected = currentFolderId === folder.id;
      const isExpanded = expandedFolders.has(folder.id);
      const hasChildren = folder.children.length > 0;

      return (
        <div key={folder.id}>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={() => handleFolderSelect(folder.id)}
              className={cn(
                "flex items-center w-full",
                "transition-colors duration-150 rounded-xl",
                "hover:bg-muted/70 active:bg-muted",
                isSelected && "bg-muted"
              )}
              style={{
                paddingLeft: `${folder.level * 12 + 12}px`,
              }}
            >
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <div className="flex items-center w-8 shrink-0">
                  {hasChildren ? (
                    <ChevronRight
                      className={cn(
                        "h-4 w-4 shrink-0 text-muted-foreground",
                        "transition-transform duration-200 ease-out",
                        isExpanded && "rotate-90",
                        isSelected && "text-emerald-600 dark:text-emerald-400"
                      )}
                      onClick={(e) => toggleFolder(folder.id, e)}
                    />
                  ) : (
                    <div className="w-4" />
                  )}
                  {isExpanded ? (
                    <FolderOpen
                      className={cn(
                        "h-4 w-4 shrink-0 fill-current text-muted-foreground",
                        isSelected && "text-emerald-600 dark:text-emerald-400"
                      )}
                    />
                  ) : (
                    <Folder
                      className={cn(
                        "h-4 w-4 shrink-0 fill-current text-muted-foreground",
                        isSelected && "text-emerald-600 dark:text-emerald-400"
                      )}
                    />
                  )}
                </div>
                <span
                  className={cn(
                    "truncate text-sm",
                    isSelected &&
                      "text-emerald-600 dark:text-emerald-400 font-medium"
                  )}
                >
                  {folder.name}
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>

          {hasChildren && (
            <AnimatedCollapse open={isExpanded}>
              {renderFolderTree(folder.children)}
            </AnimatedCollapse>
          )}
        </div>
      );
    });
  };

  const SidebarSkeleton = () => (
    <div className="space-y-4 p-4">
      <div className="space-y-2">
        {[...Array(5)].map((_, i) => (
          <Skeleton key={i} className="h-8 w-full rounded-md" />
        ))}
      </div>
    </div>
  );

  return (
    <Sidebar className="flex flex-col h-screen bg-[#F9F9F9]">
      <SidebarHeader className="flex-shrink-0">
        <SidebarMenu>
          <SidebarMenuItem>
            {loading ? (
              <Skeleton className="h-10 w-full" />
            ) : (
              <SidebarMenuButton
                size="lg"
                asChild
                className="hover:bg-transparent rounded-none pr-0"
              >
                <Link
                  href="/"
                  className="pl-0 flex items-center gap-2 justify-start rounded-none pr-0 w-full h-[60px]"
                >
                  {isLoading ? (
                    <Skeleton className="w-[260px] h-[60px]" />
                  ) : (
                    <Image
                      src={images[0]?.url || "/logo.png"}
                      alt="Logo"
                      width={260}
                      height={60}
                      style={{
                        objectFit: "contain",
                      }}
                    />
                  )}
                </Link>
              </SidebarMenuButton>
            )}
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="flex-1 min-h-0 overflow-y-auto hide-scrollbar">
        <SidebarGroup>
          <SidebarMenu>
            {loading ? (
              <SidebarSkeleton />
            ) : folderTree.length > 0 ? (
              renderFolderTree(folderTree)
            ) : (
              <div className="flex flex-col items-center justify-center px-4 py-8 text-sm text-muted-foreground space-y-2">
                <Folder className="h-8 w-8 opacity-50" />
                <span>No folders yet</span>
              </div>
            )}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
