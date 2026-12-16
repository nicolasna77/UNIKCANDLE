"use client";
import { Button } from "@/components/ui/button";
import { ShoppingBag, Star, Minus, Plus, Video, Mic } from "lucide-react";
import ReviewProduct from "./review-product";
import { useQuery } from "@tanstack/react-query";
import { fetchProductById, type ProductWithDetails } from "@/services/products";
import LoadingPage from "./loading";
import { useCart } from "@/context/CartContext";
import VideoRecord from "./video-record";
import AudioRecord from "./audio-record";
import TextMessage from "./text-message";
import MedallionEngraving from "./medallion-engraving";
import { toast } from "sonner";
import ProductImageCarousel from "@/components/ProductImageCarousel";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Category, Scent } from "@prisma/client";
import { useState, useEffect } from "react";
import SelectScentComponant from "./select-scent-componant";
import { useTranslations, useLocale } from "next-intl";
import {
  getProductTranslation,
  getCategoryTranslation,
  getScentTranslation,
} from "@/lib/product-translation";

// Catégorie "Bougie prête à écouter" : le message est déjà fourni par la boutique,
// le client n'a donc rien à enregistrer.
const isReadyToListenCategory = (name?: string | null) => {
  if (!name) return false;
  const n = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return n.includes("pret") && n.includes("ecouter");
};

// Composant pour l'affichage du prix
const PriceDisplay = ({ price }: { price: number }) => {
  if (typeof price !== "number") return null;
  return (
    <div className="text-3xl font-bold text-primary">{price.toFixed(2)} €</div>
  );
};

// Composant pour l'affichage des avis
const ReviewDisplay = ({ count }: { count: number }) => {
  const t = useTranslations("products.card");
  return (
    <div className="flex items-center gap-2">
      <Star className="h-5 w-5 text-yellow-400 fill-current" />
      <span className="text-sm font-medium text-secondary-foreground">
        {count} {t("reviews")}
      </span>
    </div>
  );
};

// Composant pour l'affichage de la catégorie
const CategoryDisplay = ({
  category,
  translatedName,
}: {
  category: Category | null | undefined;
  translatedName: string;
}) => {
  const t = useTranslations("products.detail");
  if (!category) return null;

  return (
    <Badge
      className="flex items-center gap-2"
      style={{ backgroundColor: category.color || "#ccc" }}
    >
      <span className="text-sm text-white">
        {translatedName || t("noCategory")}
      </span>
    </Badge>
  );
};

// Composant pour l'affichage d'un parfum sélectionné (quand 1 seul parfum)
const ScentDisplay = ({
  scent,
  locale,
}: {
  scent: Scent | null | undefined;
  locale: string;
}) => {
  const t = useTranslations("products.detail");
  if (!scent) return null;

  const translatedName = getScentTranslation(scent, "name", locale);
  const translatedDescription = getScentTranslation(
    scent,
    "description",
    locale,
  );

  return (
    <Card className="border-border/50 bg-card/50 overflow-hidden">
      {scent.color && (
        <div className="h-1 w-full" style={{ backgroundColor: scent.color }} />
      )}
      <CardHeader className="pb-3">
        <CardTitle className="text-lg font-semibold flex items-center gap-2">
          <span className="text-2xl">🌸</span>
          {t("scent")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-start gap-4">
          {scent.icon && (
            <div
              className="shrink-0 flex items-center justify-center w-14 h-14 rounded-xl"
              style={{
                backgroundColor: scent.color ? `${scent.color}20` : undefined,
              }}
            >
              <span className="text-4xl">{scent.icon}</span>
            </div>
          )}
          <div className="flex-1 space-y-2">
            <h4 className="font-semibold text-foreground text-lg">
              {translatedName || t("noName")}
            </h4>
            {translatedDescription && (
              <p className="text-sm text-muted-foreground leading-relaxed">
                {translatedDescription}
              </p>
            )}
            {scent.notes && scent.notes.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {scent.notes.map((note: string, index: number) => (
                  <Badge key={index} variant="secondary">
                    {note}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

const DetailProduct = ({ productId }: { productId: string }) => {
  const t = useTranslations("products");
  const locale = useLocale();
  const {
    data: product,
    isLoading,
    error,
  } = useQuery<ProductWithDetails>({
    queryKey: ["productdetail", productId],
    queryFn: () => fetchProductById(productId),
    retry: 1,
    retryDelay: 1000,
  }) as {
    data: ProductWithDetails | undefined;
    isLoading: boolean;
    error: Error | null;
  };
  const { addToCart } = useCart();
  const [currentVideoUrl, setCurrentVideoUrl] = useState<string | undefined>();
  const [currentAudioUrl, setCurrentAudioUrl] = useState<string | undefined>();
  const [messageMode, setMessageMode] = useState<"video" | "audio">("video");
  const [currentTextMessage, setCurrentTextMessage] = useState<
    string | undefined
  >();
  const [currentEngravingText, setCurrentEngravingText] = useState<
    string | undefined
  >();
  const [quantity, setQuantity] = useState(1);
  const [selectedScent, setSelectedScent] = useState<Scent | undefined>();

  useEffect(() => {
    if (product?.scents && product.scents.length > 0 && !selectedScent) {
      setSelectedScent(product.scents[0]);
    }
  }, [product, selectedScent]);

  // Get translated fields based on current locale
  const translatedName = product
    ? getProductTranslation(product, "name", locale)
    : "";
  const translatedDescription = product
    ? getProductTranslation(product, "description", locale)
    : "";
  const translatedSubTitle = product
    ? getProductTranslation(product, "subTitle", locale)
    : "";
  const translatedCategoryName = product?.category
    ? getCategoryTranslation(product.category, "name", locale)
    : "";

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <LoadingPage />
      </div>
    );
  }

  if (error || !product) {
    console.error("Erreur ou produit non trouvé:", { error, product });
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <div className="text-destructive text-xl font-semibold">
          {error?.message || t("detail.errorLoading")}
        </div>
        <p className="text-muted-foreground">{t("detail.productNotFound")}</p>
        <Button
          variant="outline"
          onClick={() => window.location.reload()}
          className="mt-4"
        >
          {t("detail.retry")}
        </Button>
      </div>
    );
  }

  const requiresMessage =
    product.messageType !== "text" &&
    !isReadyToListenCategory(product.category?.name);

  const handleAddToCart = () => {
    if (!product || !product.price) {
      toast.error(t("detail.priceNotAvailable"));
      return;
    }

    if (!selectedScent) {
      toast.error(t("detail.selectScent") || "Veuillez sélectionner un parfum");
      return;
    }

    if (requiresMessage && !currentVideoUrl && !currentAudioUrl) {
      toast.error("Un message vidéo ou audio est obligatoire", {
        description:
          "Enregistrez ou importez un message avant d'ajouter ce produit au panier.",
      });
      return;
    }

    addToCart({
      id: product.id,
      name: translatedName,
      price: product.price,
      imageUrl: product.images[0]?.url || "",
      selectedScent,
      description: translatedDescription,
      subTitle: translatedSubTitle,
      category: product.category,
      videoUrl: currentVideoUrl,
      audioUrl: currentAudioUrl,
      textMessage: currentTextMessage,
      engravingText: currentEngravingText,
      engravingPrice: product.hasEngraving
        ? (product.engravingPrice ?? 0)
        : undefined,
      quantity,
    });
    toast.success(t("card.addedToCart"));
  };

  return (
    <section>
      <div className="max-w-7xl mx-auto">
        <div className="lg:grid lg:grid-cols-2 lg:gap-12">
          {/* Colonne de gauche - Carrousel d'images du produit */}
          <div className="relative">
            <ProductImageCarousel
              images={product.images || []}
              productName={translatedName}
            />
          </div>

          {/* Colonne de droite - Informations produit */}
          <div className="mt-8 lg:mt-0 space-y-6">
            {/* En-tête produit */}
            <div className="space-y-4">
              <div className="flex md:flex-row flex-col justify-between md:items-center gap-4">
                <h1 className="text-3xl font-bold text-balance ">
                  {translatedName}
                </h1>
                <PriceDisplay price={product.price} />
              </div>

              <div className="flex items-center gap-4">
                <ReviewDisplay count={product.reviewCount} />
                <CategoryDisplay
                  category={product.category}
                  translatedName={translatedCategoryName}
                />
              </div>

              <p className="text-lg text-muted-foreground">
                {translatedSubTitle}
              </p>
            </div>

            <Separator />

            {/* Affichage/sélection du parfum */}
            {product.scents.length > 1 ? (
              <SelectScentComponant
                product={{ ...product, scents: product.scents }}
                selectedScent={selectedScent || product.scents[0]}
                setSelectedScent={setSelectedScent}
              />
            ) : (
              <ScentDisplay
                scent={selectedScent || product.scents[0]}
                locale={locale}
              />
            )}

            {/* Message personnalisé - Vidéo, Audio ou Texte selon le type */}
            {!requiresMessage && product.messageType !== "text" ? null : product.messageType === "text" ? (
              <TextMessage
                productId={product.id}
                onTextChange={setCurrentTextMessage}
              />
            ) : (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={messageMode === "video" ? "default" : "outline"}
                    className="flex-1"
                    onClick={() => {
                      setMessageMode("video");
                      setCurrentAudioUrl(undefined);
                    }}
                  >
                    <Video className="w-4 h-4 mr-2" />
                    Vidéo
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={messageMode === "audio" ? "default" : "outline"}
                    className="flex-1"
                    onClick={() => {
                      setMessageMode("audio");
                      setCurrentVideoUrl(undefined);
                    }}
                  >
                    <Mic className="w-4 h-4 mr-2" />
                    Audio
                  </Button>
                </div>
                {messageMode === "video" ? (
                  <VideoRecord
                    productId={product.id}
                    onVideoChange={setCurrentVideoUrl}
                  />
                ) : (
                  <AudioRecord
                    productId={product.id}
                    onAudioChange={setCurrentAudioUrl}
                  />
                )}
              </div>
            )}

            {/* Gravure médaillon */}
            {product.hasEngraving && (
              <MedallionEngraving
                productId={product.id}
                engravingPrice={product.engravingPrice ?? null}
                quantity={quantity}
                onEngravingChange={setCurrentEngravingText}
              />
            )}

            {/* Sélecteur de quantité + Bouton panier */}
            <div className="flex gap-3 items-center">
              <div className="flex items-center border rounded-lg overflow-hidden">
                <button
                  type="button"
                  className="px-3 py-2 hover:bg-muted transition-colors disabled:opacity-40"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  disabled={quantity <= 1}
                  aria-label="Diminuer la quantité"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-4 py-2 font-semibold text-sm min-w-12 text-center">
                  {quantity}
                </span>
                <button
                  type="button"
                  className="px-3 py-2 hover:bg-muted transition-colors"
                  onClick={() => setQuantity((q) => q + 1)}
                  aria-label="Augmenter la quantité"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <Button
                onClick={handleAddToCart}
                size="lg"
                className="flex-1"
                disabled={requiresMessage && !currentVideoUrl && !currentAudioUrl}
              >
                <ShoppingBag className="w-5 h-5 mr-2" />
                {t("addToCart")}
              </Button>
            </div>
          </div>
        </div>

        {/* Description et avis */}
        <div className="mt-16 space-y-8">
          <div className=" py-6">
            <h2 className="text-2xl font-bold mb-4">
              {t("detail.description")}
            </h2>
            <div
              className="prose prose-sm dark:prose-invert max-w-none leading-relaxed [&_p]:my-3 [&_p:empty]:h-[1.2em]"
              dangerouslySetInnerHTML={{ __html: translatedDescription }}
            />
          </div>

          <ReviewProduct product={product} />
        </div>
      </div>
    </section>
  );
};

export default DetailProduct;
