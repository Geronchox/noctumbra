import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { callGemini, generateConversationTitle } from '../lib/gemini';
import { Message } from '../types';

export function useConversation(conversationId: string) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [sending, setSending] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState<string>('');

  useEffect(() => {
    async function fetchMessages() {
      try {
        const { data, error } = await supabase
          .from('messages')
          .select('*')
          .eq('conversation_id', conversationId)
          .order('created_at', { ascending: true });

        if (error) {
          console.error('Error fetching messages:', error);
          return;
        }

        if (data) {
          setMessages(data as Message[]);
        }
      } catch (err) {
        console.error('Error fetching messages:', err);
      } finally {
        setLoading(false);
      }
    }

    fetchMessages();
  }, [conversationId]);

  const sendMessage = useCallback(async (content: string) => {
    if (sending || !content.trim()) {
      return;
    }

    setSending(true);
    setError(null);

    try {
      const { data: userMessageData, error: userMessageError } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          role: 'user',
          content: content.trim(),
        })
        .select()
        .single();

      if (userMessageError) {
        console.error('Error inserting user message:', userMessageError);
        setSending(false);
        return;
      }

      const userMessage = userMessageData as Message;
      setMessages((prev) => [...prev, userMessage]);

      if (messages.length === 0) {
        const generatedTitle = await generateConversationTitle(content.trim());
        await supabase
          .from('conversations')
          .update({ title: generatedTitle })
          .eq('id', conversationId);
        setTitle(generatedTitle);
      }

      const history = messages
        .concat(userMessage)
        .map((msg) => ({
          role: msg.role === 'user' ? 'user' : 'model',
          parts: [{ text: msg.content }],
        }));

      const assistantResponseText = await callGemini(history);

      const { data: assistantMessageData, error: assistantMessageError } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          role: 'assistant',
          content: assistantResponseText,
        })
        .select()
        .single();

      if (assistantMessageError) {
        console.error('Error inserting assistant message:', assistantMessageError);
        setSending(false);
        return;
      }

      const assistantMessage = assistantMessageData as Message;
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      console.error('Error sending message:', err);
      setError(
        err instanceof Error && err.message === 'RATE_LIMIT_EXCEEDED'
          ? 'RATE_LIMIT_EXCEEDED'
          : 'No se pudo obtener respuesta. Intentá de nuevo.'
      );
    } finally {
      setSending(false);
    }
  }, [conversationId, messages, sending]);

  return { messages, loading, sending, error, sendMessage, title };
}
