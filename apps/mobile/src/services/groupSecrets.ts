import * as SecureStore from 'expo-secure-store';
export const readGroupSecret = SecureStore.getItemAsync;
export const storeGroupSecret = SecureStore.setItemAsync;
export const removeGroupSecret = SecureStore.deleteItemAsync;
