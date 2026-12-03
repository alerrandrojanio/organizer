import { z } from "zod";

/** Login com e-mail (ou usuário) e senha. Não há cadastro: contas são criadas pelo dono do app no Clerk. */
export const passwordSignInSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "Informe seu e-mail ou usuário.")
    .max(254, "O e-mail ou usuário é longo demais."),
  password: z
    .string()
    .min(1, "Informe sua senha.")
    .max(256, "A senha é longa demais."),
});

export type PasswordSignInInput = z.infer<typeof passwordSignInSchema>;
