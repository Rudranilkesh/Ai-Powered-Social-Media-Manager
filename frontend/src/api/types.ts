export interface Account {
    _id: string;
    platform: string;
    handle: string;
    status: "connected" | "disconnected";
    zernioAccountId?: string;
    avatarUrl?: string;
}

export interface Post {
    _id: string;
    content: string;
    platforms: string[];
    status: "draft" | "scheduled" | "publishing" | "published" | "failed";
    scheduledFor: string;
    createdAt?: string;
    updatedAt?: string;
    publishedAt?: string;
    mediaUrl?: string;
    mediaType?: "image" | "video";
    publishError?: string;
}

export interface PostRecord extends Omit<Post, "scheduledFor"> {
    scheduledfor: string;
    scheduledFor?: string;
}

export interface Generation {
    _id: string;
    prompt?: string;
    content: string;
    tone: string;
    createdAt: string;
    mediaUrl?: string;
    mediaType?: "image" | "video";
    imageWarning?: string;
}

export interface Activity {
    _id: string;
    actionType: string;
    description: string;
    createdAt: string;
    relatedPost?: { _id: string; content: string } | null;
}

export interface DashboardData {
    stats: { scheduled: number; published: number; failed: number; connectedAccounts: number; generations: number };
    activities: Activity[];
}

export interface ScheduleInput {
    content: string;
    platforms: string[];
    scheduledFor: string;
    media?: File;
    mediaUrl?: string;
    mediaType?: "image" | "video";
}

export const normalizePost = (post: PostRecord): Post => ({ ...post, scheduledFor: post.scheduledFor ?? post.scheduledfor });
export const isConnectedAccount = (account: Account) => account.status === "connected" && Boolean(account.zernioAccountId?.trim());
const platformAliases: Record<string, string> = { facebook_page: "facebook", linkedin_page: "linkedin", instagram_business: "instagram" };
export const canonicalPlatform = (id: string): string => platformAliases[id] ?? id;
export const contentLimit = (platforms: string[]) => platforms.includes("twitter") ? 280 : platforms.includes("instagram") ? 2200 : 3000;
