import "dotenv/config";

export const getRequiredEnv = (name: string): string => {
    const value = process.env[name];
    if (!value?.trim()) throw new Error(`${name} is not configured`);
    return value;
};
