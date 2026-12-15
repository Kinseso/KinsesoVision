export const identities=["Woman","Man","Non-binary"] as const
export const preferences=["Woman","Man","Non-binary","Any adult"] as const
export const goals=["Friendship","Dating","Long-term relationship"] as const
export const cities=["Bradford","Leeds","London","Manchester","Birmingham","Lagos","Other"] as const
export const interests=["Art","Books","Cooking","Dance","Film","Gardening","Music","Sport","Travel","Walking"] as const
export const openers=["Hello everyone!","What do you enjoy on weekends?","Which hobby would you love to try?","What is your ideal first date?","Coffee and a walk","A gallery visit","A live music event","Thanks for meeting me."] as const
export const lines=[...openers,...interests.map(t=>"I enjoy "+t.toLowerCase()+".")]
