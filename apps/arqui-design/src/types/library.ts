export interface LibraryItem {
  id: string;
  name: string;
  category: string;
  description: string;
  project: unknown;
  createdAt: string;
  updatedAt: string;
  favorite: boolean;
  mode?: "2d" | "3d";
  thumbnailDataUrl?: string;
  source?: "local" | "remote";
}
