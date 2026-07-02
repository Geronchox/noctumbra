import { useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { Conversation } from '../types';

export function useConversations() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [allConversations, setAllConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchConversations = useCallback(async () => {
    setLoading(true);
    try {
      const { data: recentData, error: recentError } = await supabase
        .from('conversations')
        .select('id, title, created_at')
        .order('created_at', { ascending: false })
        .limit(3);

      const { data: allData, error: allError } = await supabase
        .from('conversations')
        .select('id, title, created_at')
        .order('created_at', { ascending: false });

      if (recentError || allError) {
        setConversations([]);
        setAllConversations([]);
      } else {
        setConversations(recentData as Conversation[]);
        setAllConversations(allData as Conversation[]);
      }
    } catch {
      setConversations([]);
      setAllConversations([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const createConversation = useCallback(async (userId: string): Promise<string | null> => {
    const { data, error } = await supabase
      .from('conversations')
      .insert({
        user_id: userId,
        title: 'Nueva conversación',
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating conversation:', error);
      return null;
    }

    return data.id as string;
  }, []);

  const deleteConversation = useCallback(async (conversationId: string): Promise<boolean> => {
    const { error } = await supabase
      .from('conversations')
      .delete()
      .eq('id', conversationId);

    if (error) {
      console.error('Error deleting conversation:', error.message);
      return false;
    }

    setConversations((prev) => prev.filter((c) => c.id !== conversationId));
    setAllConversations((prev) => prev.filter((c) => c.id !== conversationId));
    return true;
  }, []);

  return {
    conversations,
    allConversations,
    loading,
    fetchConversations,
    createConversation,
    deleteConversation,
  };
}
