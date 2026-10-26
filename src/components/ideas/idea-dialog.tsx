"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { cleanTags, MAX_TAGS } from "@/lib/ideas";
import { updateIdeaSchema } from "@/lib/schemas";
import type { IdeaItem } from "@/lib/types";
import { updateIdea } from "@/server/actions/ideas";
import { IdeaImagesEditor } from "./idea-images-editor";

type IdeaForm = z.input<typeof updateIdeaSchema>;
type IdeaData = z.infer<typeof updateIdeaSchema>;

/** Edição de uma ideia (título, resumo, palavras-chave e imagens). */
export function IdeaDialog({
  idea,
  onClose,
}: {
  idea: IdeaItem | null;
  onClose: () => void;
}) {
  return (
    <Modal open={!!idea} onClose={onClose} title="Editar ideia" size="md">
      {idea ? (
        <IdeaEditForm key={idea.id} idea={idea} onClose={onClose} />
      ) : null}
    </Modal>
  );
}

function IdeaEditForm({
  idea,
  onClose,
}: {
  idea: IdeaItem;
  onClose: () => void;
}) {
  const [pendente, startTransition] = useTransition();
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<IdeaForm, unknown, IdeaData>({
    resolver: zodResolver(updateIdeaSchema),
    defaultValues: {
      id: idea.id,
      title: idea.title,
      summary: idea.summary ?? "",
      tags: idea.tags,
    },
  });

  const salvar = handleSubmit((dados) => {
    startTransition(async () => {
      const r = await updateIdea(dados);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success("Ideia atualizada.");
      onClose();
    });
  });

  return (
    <form onSubmit={salvar} className="flex flex-col gap-4" noValidate>
      <Field label="Título" htmlFor="idea-title" error={errors.title?.message}>
        <Input
          id="idea-title"
          autoFocus
          aria-invalid={errors.title ? true : undefined}
          {...register("title")}
        />
      </Field>
      <Field
        label="Resumo"
        htmlFor="idea-summary"
        error={errors.summary?.message}
      >
        <Textarea id="idea-summary" rows={5} {...register("summary")} />
      </Field>
      <Controller
        control={control}
        name="tags"
        render={({ field }) => (
          <Field
            label="Palavras-chave"
            htmlFor="idea-tags"
            error={errors.tags?.message ?? errors.tags?.[0]?.message}
            hint={`Separe por vírgula. Até ${MAX_TAGS}.`}
          >
            <Input
              id="idea-tags"
              defaultValue={field.value.join(", ")}
              placeholder="produto, marketing, ia"
              onChange={(e) =>
                field.onChange(cleanTags(e.target.value.split(",")))
              }
            />
          </Field>
        )}
      />
      <IdeaImagesEditor ideaId={idea.id} images={idea.images} />
      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button variant="ghost" onClick={onClose} disabled={pendente}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pendente}>
          {pendente ? "Salvando…" : "Salvar"}
        </Button>
      </div>
    </form>
  );
}
