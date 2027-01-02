import type { Developer, Film } from '@dorkroom/api';
import {
  type CustomRecipeFormData,
  recipeIdOf,
  useCustomRecipes,
} from '@dorkroom/logic';
import { ResponsiveModal } from '@dorkroom/ui';
import {
  CustomRecipeForm,
  type DevelopmentCombinationView,
} from '@dorkroom/ui/development-recipes';
import type { FC } from 'react';
import {
  convertRecipeToFormData,
  type CustomRecipeStart,
  startCustomRecipeFormData,
} from '../utils/recipeUtils';

export interface CustomRecipeModalProps {
  isOpen: boolean;
  onClose: () => void;
  isMobile: boolean;
  editingRecipe: DevelopmentCombinationView | null;
  /** What a new recipe starts from. */
  start: CustomRecipeStart;
  isSubmitting: boolean;
  onSubmit: (data: CustomRecipeFormData) => Promise<void>;
  filmOptions: Array<{ label: string; value: string }>;
  developerOptions: Array<{ label: string; value: string }>;
  allFilms: Film[];
  allDevelopers: Developer[];
}

export const CustomRecipeModal: FC<CustomRecipeModalProps> = ({
  isOpen,
  onClose,
  isMobile,
  editingRecipe,
  start,
  isSubmitting,
  onSubmit,
  filmOptions,
  developerOptions,
  allFilms,
  allDevelopers,
}) => {
  const title = editingRecipe ? 'Edit custom recipe' : 'Add custom recipe';
  const { customRecipes } = useCustomRecipes();
  const source = editingRecipe ?? start.view;
  const storedRecipe = source
    ? customRecipes.find((r) => r.id === recipeIdOf(source))
    : undefined;
  const initialValue = editingRecipe
    ? convertRecipeToFormData(editingRecipe, storedRecipe)
    : startCustomRecipeFormData(start, storedRecipe);

  return (
    <ResponsiveModal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      size="lg"
      mobileSize="lg"
      mobileMaxHeight="100dvh"
      isMobile={isMobile}
      drawerBodyClassName="pb-0"
    >
      <CustomRecipeForm
        initialValue={initialValue}
        onSubmit={onSubmit}
        onCancel={onClose}
        filmOptions={filmOptions}
        developerOptions={developerOptions}
        allFilms={allFilms}
        allDevelopers={allDevelopers}
        isSubmitting={isSubmitting}
      />
    </ResponsiveModal>
  );
};
